(() => {
    const root = document.documentElement;

    /* Site Mode vs Game Mode: the home page (index.html) reads this to decide where to send you.
       Only the Site Mode home switches you into Site Mode; inner pages (Projects...) leave your mode alone,
       so someone playing the game comes back to the game. */
    if (document.body.dataset.page === 'site-home') {
        try {
            sessionStorage.setItem('bk-mode', 'site');
        } catch (e) { /* storage unavailable */ }
    }
    document.addEventListener('click', (e) => {
        const link = e.target.closest('[data-mode="game"]');
        if (!link) return;
        try {
            sessionStorage.setItem('bk-mode', 'game');
        } catch (err) { /* storage unavailable */ }
    });

    /* Header: hairline appears once the page scrolls */
    const header = document.querySelector('.site-header');
    const onScrollHeader = () => header.classList.toggle('is-scrolled', window.scrollY > 4);
    onScrollHeader();
    window.addEventListener('scroll', onScrollHeader, { passive: true });

    /* Mobile menu */
    const toggle = document.querySelector('.menu-toggle');
    const menu = document.getElementById('menu');

    const setMenu = (open) => {
        toggle.setAttribute('aria-expanded', String(open));
        document.body.style.overflow = open ? 'hidden' : '';
        if (open) {
            menu.hidden = false;
            requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-open')));
        } else {
            menu.classList.remove('is-open');
            setTimeout(() => {
                if (toggle.getAttribute('aria-expanded') === 'false') menu.hidden = true;
            }, 400);
        }
    };

    if (toggle && menu) {
        toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
        menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
                setMenu(false);
                toggle.focus();
            }
        });
        window.matchMedia('(min-width: 761px)').addEventListener('change', (e) => {
            if (e.matches) setMenu(false);
        });
    }

    /* Intro: start once the fonts and portrait are ready, so nothing reflows or pops in mid-animation */
    const startIntro = () => {
        if (root.classList.contains('is-loaded')) return;
        root.classList.add('is-loaded');
        setTimeout(() => root.classList.add('is-settled'), 2600);
    };
    const portrait = document.querySelector('.profile-photo img');
    const ready = [
        document.fonts ? document.fonts.ready : null,
        portrait && portrait.decode ? portrait.decode().catch(() => { }) : null,
    ].filter(Boolean);
    Promise.all(ready).then(() => requestAnimationFrame(startIntro));
    setTimeout(startIntro, 1400);

    /* Scroll reveals: things that come into view together follow one another */
    const revealables = document.querySelectorAll('[data-reveal]');
    const reveal = (el, stagger) => {
        el.style.setProperty('--stagger', stagger + 'ms');
        el.classList.add('is-in');
        setTimeout(() => el.classList.add('is-done'), 1600 + stagger);
    };
    if (!('IntersectionObserver' in window)) {
        revealables.forEach((el) => el.classList.add('is-in', 'is-done'));
    } else {
        const io = new IntersectionObserver((entries) => {
            entries.filter((entry) => entry.isIntersecting).forEach((entry, i) => {
                reveal(entry.target, Math.min(i * 85, 600));
                io.unobserve(entry.target);
            });
        }, { rootMargin: '0px 0px -6% 0px' });
        revealables.forEach((el) => io.observe(el));
    }

    /* Focus: light up whichever area crosses the middle of the screen */
    const blocks = [...document.querySelectorAll('.focus-block')];
    const index = document.querySelector('.focus-index');
    const marker = index && index.querySelector('.focus-marker');
    const indexLinks = index ? [...index.querySelectorAll('a')] : [];

    const placeMarker = () => {
        const active = indexLinks.find((a) => a.classList.contains('is-active'));
        if (!marker || !active) return;
        marker.style.setProperty('--y', active.offsetTop + 'px');
        marker.style.setProperty('--h', active.offsetHeight + 'px');
    };

    const setActive = (id) => {
        blocks.forEach((b) => b.classList.toggle('is-active', b.id === id));
        indexLinks.forEach((a) => {
            const on = a.getAttribute('href') === '#' + id;
            a.classList.toggle('is-active', on);
            if (on) a.setAttribute('aria-current', 'true');
            else a.removeAttribute('aria-current');
        });
        placeMarker();
    };

    if (blocks.length && 'IntersectionObserver' in window) {
        const band = new IntersectionObserver((entries) => {
            entries.forEach((entry) => { if (entry.isIntersecting) setActive(entry.target.id); });
        }, { rootMargin: '-45% 0px -50% 0px' });
        blocks.forEach((b) => band.observe(b));
    }
    placeMarker();
    window.addEventListener('resize', placeMarker);
    if (document.fonts) document.fonts.ready.then(placeMarker);

    /* About: the journey line fills as you scroll. It eases toward where you are rather than jumping,
       so it glides even when the wheel scrolls in steps. Dots light up as the line reaches them. */
    const journey = document.querySelector('.journey');
    if (journey) {
        const track = journey.querySelector('.journey-track');
        const line = journey.querySelector('.journey-line');
        const stops = [...journey.querySelectorAll('.stop')];
        const trackerDate = journey.querySelector('.journey-tracker-date');
        let dots = [];
        let lineTop = 0;
        let lineHeight = 1;
        let target = 0;
        let shown = 0;
        let frame = 0;
        let lastTime = 0;

        // distance from an ancestor's top, ignoring transforms (a card mid-slide can become the offsetParent)
        const offsetWithin = (el, ancestor) => {
            let y = 0;
            for (let n = el; n && n !== ancestor; n = n.offsetParent) {
                y += n.offsetTop + (n.offsetParent && n.offsetParent !== ancestor ? n.offsetParent.clientTop : 0);
            }
            return y;
        };

        // each dot sits level with its card's logo, and the line runs from the first dot to the last
        const layout = () => {
            dots = stops.map((s) => {
                const d = s.querySelector('.stop-dot');
                const logo = s.querySelector('.stop-logo');
                const mid = offsetWithin(logo, s) + logo.offsetHeight / 2;
                d.style.top = (mid - d.offsetHeight / 2) + 'px';
                return offsetWithin(s, track) + mid;
            });
            lineTop = dots[0];
            lineHeight = Math.max(1, dots[dots.length - 1] - dots[0]);
            line.style.top = lineTop + 'px';
            line.style.height = lineHeight + 'px';
            measure();
        };

        const step = (now) => {
            frame = 0;
            const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
            lastTime = now;
            // eases in over about half a second at any frame rate (a filling line isn't the kind of motion
            // reduced-motion asks to avoid, so it glides for everyone)
            shown += (target - shown) * (1 - Math.exp(-dt * 7));
            if (Math.abs(target - shown) < 0.0005) shown = target;
            journey.style.setProperty('--fill', shown.toFixed(4));
            const reached = lineTop + shown * lineHeight + 1;
            let current = 0;
            stops.forEach((s, i) => {
                const on = dots[i] <= reached;
                s.classList.toggle('is-reached', on);
                if (on) current = i;
            });
            if (trackerDate && trackerDate.textContent !== stops[current].dataset.date) {
                trackerDate.textContent = stops[current].dataset.date;
            }
            if (shown !== target) frame = requestAnimationFrame(step);
            else lastTime = 0;
        };

        // the line's tip follows a point a little below the middle of the screen
        function measure() {
            const r = track.getBoundingClientRect();
            const vh = window.innerHeight;
            target = Math.max(0, Math.min(1, (vh * 0.6 - (r.top + lineTop)) / lineHeight));
            journey.classList.toggle('is-in-view', r.top < vh * 0.7 && r.bottom > vh * 0.3);
            if (!frame) frame = requestAnimationFrame(step);
        }

        layout();
        window.addEventListener('scroll', measure, { passive: true });
        window.addEventListener('resize', layout);
        window.addEventListener('load', layout);
        if (document.fonts) document.fonts.ready.then(layout);
        if ('ResizeObserver' in window) new ResizeObserver(layout).observe(track);
    }

    /* Scroll cue: once the intro has settled, a small "Scroll" hint at the bottom of the first screen, but
       only when that screen looks like it might be the whole page (empty space below the intro, and the
       next section hasn't faded in yet). Its job is done after your first scroll, so it fades for good. */
    const cue = document.querySelector('.scroll-cue');
    if (cue) {
        const content = ['.hero-actions', '.profile'].map((sel) => document.querySelector(sel)).filter(Boolean);
        const next = document.getElementById('focus-title');
        let ready = false;
        let done = false;
        const updateCue = () => {
            if (window.scrollY > 40) done = true;
            const bottom = Math.max(...content.map((el) => el.getBoundingClientRect().bottom + window.scrollY));
            const room = window.innerHeight - bottom >= 104;
            const nextShowing = next && next.classList.contains('is-in') && next.getBoundingClientRect().top < window.innerHeight;
            cue.classList.toggle('is-shown', ready && !done && room && !nextShowing);
        };
        window.addEventListener('scroll', updateCue, { passive: true });
        window.addEventListener('resize', updateCue);
        setTimeout(() => {
            ready = true;
            updateCue();
        }, 1600);
    }

    /* Contact panel: unfolds to full width as it comes into view */
    const panel = document.querySelector('.contact-panel');
    if (panel && 'IntersectionObserver' in window) {
        const unfold = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) {
                panel.classList.add('is-open');
                unfold.disconnect();
            }
        }, { rootMargin: '0px 0px -15% 0px' });
        unfold.observe(panel);
    } else if (panel) {
        panel.classList.add('is-open');
    }
})();
