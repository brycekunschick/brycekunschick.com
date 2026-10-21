/* ALTO: a field of points that drifts in layers of depth, leans as the mouse moves, makes room around the
   cursor, links up to it, and ripples out wherever you click. */
(() => {
    const canvas = document.querySelector('.alto-field');
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mouseScreen = window.matchMedia('(pointer: fine)').matches;

    const COLORS = [[96, 142, 255], [56, 189, 248], [140, 168, 255]];
    const REACH = 210; // how far the cursor's pull and light reach, px
    const pts = [];
    const ripples = [];
    const mouse = { x: 0, y: 0, sx: 0, sy: 0, glow: 0, on: false, lean: 0, leanY: 0, tx: 0, ty: 0 };
    let W = 0;
    let H = 0;
    let linkDist = 130;
    let last = 0;
    let frame = 0;

    function makePoint() {
        const z = 0.35 + Math.random() * 0.65; // depth: 0.35 far away … 1 up close
        const a = Math.random() * Math.PI * 2;
        const speed = (0.05 + Math.random() * 0.14) * z;
        return {
            x: Math.random() * W, y: Math.random() * H,
            vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
            z, r: 0.7 + z * 1.5, c: COLORS[(Math.random() * COLORS.length) | 0],
            ox: 0, oy: 0, tw: Math.random() * Math.PI * 2,
            // where it's drawn this frame
            px: 0, py: 0,
        };
    }

    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth;
        H = window.innerHeight;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        linkDist = Math.max(104, Math.min(165, Math.min(W, H) * 0.19));
        // (phones get a denser field for their size, since there's no cursor to bring it to life)
        const want = Math.round(Math.min(mouseScreen ? 180 : 80, (W * H) / (mouseScreen ? 9000 : 6000)));
        while (pts.length < want) pts.push(makePoint());
        pts.length = want;
        for (const p of pts) {
            p.x = Math.min(p.x, W);
            p.y = Math.min(p.y, H);
        }
        if (!frame) frame = requestAnimationFrame(tick);
    }

    // ---- input ----
    window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        if (!mouse.on) {
            mouse.sx = e.clientX;
            mouse.sy = e.clientY;
        }
        mouse.on = true;
        // -1 … 1 from the middle of the screen, for the lean
        mouse.tx = (e.clientX / W) * 2 - 1;
        mouse.ty = (e.clientY / H) * 2 - 1;
        wake();
    }, { passive: true });
    document.addEventListener('pointerleave', () => { mouse.on = false; });
    window.addEventListener('blur', () => { mouse.on = false; });
    window.addEventListener('pointerdown', (e) => {
        if (e.target.closest('a, button')) return;
        ripples.push({ x: e.clientX, y: e.clientY, r: 0, life: 1 });
        wake();
    }, { passive: true });

    function wake() {
        if (!frame && !document.hidden) {
            last = 0;
            frame = requestAnimationFrame(tick);
        }
    }

    // ---- simulation ----
    function step(dt) {
        const drift = reduce ? 0.25 : 1;
        const ease = 1 - Math.exp(-dt * 7);
        mouse.sx += (mouse.x - mouse.sx) * (1 - Math.exp(-dt * 12));
        mouse.sy += (mouse.y - mouse.sy) * (1 - Math.exp(-dt * 12));
        mouse.glow += ((mouse.on ? 1 : 0) - mouse.glow) * (1 - Math.exp(-dt * 4));
        if (!reduce) {
            mouse.lean += (mouse.tx * (mouse.on ? 1 : 0) - mouse.lean) * (1 - Math.exp(-dt * 2.5));
            mouse.leanY += (mouse.ty * (mouse.on ? 1 : 0) - mouse.leanY) * (1 - Math.exp(-dt * 2.5));
        }
        for (const r of ripples) {
            r.r += dt * 520;
            r.life -= dt * 0.9;
        }
        for (let i = ripples.length - 1; i >= 0; i--) if (ripples[i].life <= 0) ripples.splice(i, 1);

        const pad = 40;
        for (const p of pts) {
            p.x += p.vx * dt * 60 * drift;
            p.y += p.vy * dt * 60 * drift;
            if (p.x < -pad) p.x += W + pad * 2;
            else if (p.x > W + pad) p.x -= W + pad * 2;
            if (p.y < -pad) p.y += H + pad * 2;
            else if (p.y > H + pad) p.y -= H + pad * 2;

            // near points lean further than far ones, which gives the field depth
            const bx = p.x - mouse.lean * 26 * p.z;
            const by = p.y - mouse.leanY * 18 * p.z;

            // make room around the cursor, like a lens
            let tx = 0;
            let ty = 0;
            if (mouse.glow > 0.01) {
                const dx = bx - mouse.sx;
                const dy = by - mouse.sy;
                const d = Math.hypot(dx, dy) || 1;
                if (d < REACH) {
                    const push = (1 - d / REACH) ** 2 * 34 * p.z * mouse.glow;
                    tx += (dx / d) * push;
                    ty += (dy / d) * push;
                }
            }
            // and get pushed along by any ripple passing through
            for (const r of ripples) {
                const dx = bx - r.x;
                const dy = by - r.y;
                const d = Math.hypot(dx, dy) || 1;
                const band = Math.abs(d - r.r);
                if (band < 60) {
                    const push = (1 - band / 60) * 22 * r.life * p.z;
                    tx += (dx / d) * push;
                    ty += (dy / d) * push;
                }
            }
            p.ox += (tx - p.ox) * ease;
            p.oy += (ty - p.oy) * ease;
            p.px = bx + p.ox;
            p.py = by + p.oy;
        }
    }

    // ---- drawing ----
    const grid = new Map();
    function draw(time) {
        ctx.clearRect(0, 0, W, H);

        // the light that follows the cursor
        if (mouse.glow > 0.01) {
            const g = ctx.createRadialGradient(mouse.sx, mouse.sy, 0, mouse.sx, mouse.sy, REACH * 1.6);
            g.addColorStop(0, `rgba(96, 142, 255, ${0.16 * mouse.glow})`);
            g.addColorStop(1, 'rgba(96, 142, 255, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(mouse.sx - REACH * 1.6, mouse.sy - REACH * 1.6, REACH * 3.2, REACH * 3.2);
        }

        // links between neighbours, found through a grid so it stays quick with lots of points
        grid.clear();
        for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            const key = ((p.px / linkDist) | 0) + ',' + ((p.py / linkDist) | 0);
            if (!grid.has(key)) grid.set(key, []);
            grid.get(key).push(i);
        }
        ctx.lineWidth = 1;
        for (let i = 0; i < pts.length; i++) {
            const a = pts[i];
            const cx = (a.px / linkDist) | 0;
            const cy = (a.py / linkDist) | 0;
            for (let gx = cx - 1; gx <= cx + 1; gx++) {
                for (let gy = cy - 1; gy <= cy + 1; gy++) {
                    const cell = grid.get(gx + ',' + gy);
                    if (!cell) continue;
                    for (const j of cell) {
                        if (j <= i) continue;
                        const b = pts[j];
                        const d = Math.hypot(a.px - b.px, a.py - b.py);
                        if (d >= linkDist) continue;
                        let alpha = (1 - d / linkDist) ** 1.6 * 0.62 * Math.min(a.z, b.z);
                        // links near the cursor light up
                        if (mouse.glow > 0.01) {
                            const md = Math.hypot((a.px + b.px) / 2 - mouse.sx, (a.py + b.py) / 2 - mouse.sy);
                            if (md < REACH) alpha *= 1 + 1.8 * (1 - md / REACH) * mouse.glow;
                        }
                        ctx.strokeStyle = `rgba(${a.c[0]}, ${a.c[1]}, ${a.c[2]}, ${Math.min(0.85, alpha)})`;
                        ctx.beginPath();
                        ctx.moveTo(a.px, a.py);
                        ctx.lineTo(b.px, b.py);
                        ctx.stroke();
                    }
                }
            }
        }

        // threads from the cursor to the points around it
        if (mouse.glow > 0.01) {
            for (const p of pts) {
                const d = Math.hypot(p.px - mouse.sx, p.py - mouse.sy);
                if (d > REACH) continue;
                ctx.strokeStyle = `rgba(150, 190, 255, ${(1 - d / REACH) ** 1.5 * 0.8 * p.z * mouse.glow})`;
                ctx.beginPath();
                ctx.moveTo(mouse.sx, mouse.sy);
                ctx.lineTo(p.px, p.py);
                ctx.stroke();
            }
        }

        // ripple rings
        for (const r of ripples) {
            ctx.strokeStyle = `rgba(120, 170, 255, ${0.35 * r.life})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.lineWidth = 1;

        // the points themselves, twinkling a little
        for (const p of pts) {
            const tw = reduce ? 1 : 0.8 + 0.2 * Math.sin(time * 0.0012 + p.tw);
            let alpha = (0.45 + 0.55 * p.z) * tw;
            if (mouse.glow > 0.01) {
                const d = Math.hypot(p.px - mouse.sx, p.py - mouse.sy);
                if (d < REACH) alpha = Math.min(1, alpha + 0.5 * (1 - d / REACH) * mouse.glow);
            }
            ctx.fillStyle = `rgba(${p.c[0]}, ${p.c[1]}, ${p.c[2]}, ${alpha})`;
            ctx.beginPath();
            ctx.arc(p.px, p.py, p.r, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function tick(now) {
        frame = 0;
        if (document.hidden) return;
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
        last = now;
        step(dt);
        draw(now);
        frame = requestAnimationFrame(tick);
    }

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) wake();
    });
    window.addEventListener('resize', resize);
    resize();
})();
