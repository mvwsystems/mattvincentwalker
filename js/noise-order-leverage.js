/* ═══════════════════════════════════════════════════════════════
   NOISE · ORDER · LEVERAGE — the homepage's one big scene.

   The hero line, made physical. As you scroll through the pinned
   section, a field of loose dots and drifting fragments (noise)
   settles into four dotted pages, the grid of the notebook Matt has
   written in since 2006 and the four B's of the Vincere mark (order).
   Then the order throws its light outward, line after line, to the
   edges of the screen (leverage).

   No library. Plain canvas. Without JavaScript, or with reduced
   motion on, the three parts read as ordinary stacked text.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  const root = document.querySelector('.nol');
  if (!root) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = root.querySelector('.nol-canvas');
  const steps = [...root.querySelectorAll('.nol-step')];
  const lines = [...root.querySelectorAll('.mirror-line')];
  if (reduced || !canvas || !canvas.getContext) return;

  root.classList.add('on');
  const ctx = canvas.getContext('2d');
  const AMBER = [200, 147, 90], GLOW = [218, 167, 106], CREAM = [234, 228, 216];
  const WORDS = ['Urgent', 'Quick call?', 'New AI tool', 'Reply all', 'Can you approve', 'One more app',
    '11:48 PM', 'Overdue', 'Circling back', 'Just checking in', 'Need you on this', 'Another login'];

  let W = 0, H = 0, dpr = 1, mobile = false, cx = 0, cy = 0, S = 0;
  let dots = [], extras = [], words = [], rays = [];
  let p = 0, pShown = 0, t0 = performance.now(), visible = false;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const mix = (a, b, k) => a + (b - a) * k;
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function build() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mobile = W < 820;
    cx = mobile ? W * 0.5 : W * 0.7;
    cy = mobile ? H * 0.27 : H * 0.5;
    S = mobile ? Math.min(W * 0.62, H * 0.34) : Math.min(W * 0.3, H * 0.52);

    seed = 7;
    const g = mobile ? 7 : 10;                 // dots per side of each page
    const gap = S * 0.09;                      // gutter between the four pages
    const page = (S - gap) / 2;
    const step = page / (g - 1);
    dots = [];
    for (let q = 0; q < 4; q++) {
      const ox = cx - S / 2 + (q % 2) * (page + gap);
      const oy = cy - S / 2 + Math.floor(q / 2) * (page + gap);
      for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) {
        const ox2 = ox + i * step, oy2 = oy + j * step;
        const ang = Math.atan2(oy2 - cy, ox2 - cx) + (rnd() - 0.5) * 0.08;
        dots.push({
          nx: rnd() * W, ny: rnd() * H,                 // where it wanders while it is noise
          ox: ox2, oy: oy2,                             // its place on the dotted page
          ang, u: rnd(), sp: 0.6 + rnd() * 0.8,
          ph: rnd() * 6.28, f: 0.3 + rnd() * 0.7, amp: 18 + rnd() * 46,
          lead: q === 0 && i === 0 && j === 0,
        });
      }
    }
    extras = Array.from({ length: mobile ? 160 : 340 }, () => ({
      nx: rnd() * W, ny: rnd() * H, ph: rnd() * 6.28, f: 0.3 + rnd() * 0.9, amp: 20 + rnd() * 60,
      vx: (rnd() - 0.5) * 18, vy: (rnd() - 0.5) * 18,
    }));
    const n = mobile ? 7 : WORDS.length;
    words = WORDS.slice(0, n).map((w) => ({
      w, x: mobile ? rnd() * W : W * 0.46 + rnd() * W * 0.54, y: rnd() * H * 0.9 + H * 0.05, vx: (rnd() - 0.5) * 14, vy: (rnd() - 0.5) * 9,
      ph: rnd() * 6.28, size: mobile ? 11 : 12 + Math.round(rnd() * 3),
    }));
    const nr = mobile ? 20 : 32;
    rays = Array.from({ length: nr }, (_, i) => (i / nr) * Math.PI * 2 + (rnd() - 0.5) * 0.12);
  }

  function progress() {
    const r = root.getBoundingClientRect();
    const run = r.height - innerHeight;
    return run > 0 ? clamp(-r.top / run, 0, 1) : 0;
  }

  function setStep(v) {
    const k = v < 0.31 ? 0 : v < 0.63 ? 1 : 2;
    steps.forEach((s, i) => s.classList.toggle('active', i === k));
    root.dataset.step = k;
    /* in the noise, one line at a time is lit, as you read down */
    const lit = Math.min(lines.length - 1, Math.floor(clamp(v / 0.27, 0, 0.999) * lines.length));
    lines.forEach((l, i) => l.classList.toggle('v3d-dim', i !== lit));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) return;
    const t = (now - t0) / 1000;
    p = progress();
    pShown += (p - pShown) * 0.12;
    const v = pShown;
    setStep(p);

    const toOrder = smooth(0.22, 0.47, v);      // noise settles
    const toLev = smooth(0.6, 0.86, v);         // order reaches out
    const reach = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 40;

    ctx.clearRect(0, 0, W, H);

    /* the light that leverage throws: lines from the pages to the edges */
    if (toLev > 0.001) {
      ctx.lineWidth = 1;
      const r0 = S * 0.62;
      rays.forEach((a, i) => {
        const len = mix(r0, reach, smooth(i / rays.length * 0.35, 0.65 + i / rays.length * 0.35, toLev));
        const gr = ctx.createLinearGradient(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        gr.addColorStop(0, rgba(GLOW, 0));
        gr.addColorStop(0.35, rgba(GLOW, 0.28 * toLev));
        gr.addColorStop(1, rgba(GLOW, 0));
        ctx.strokeStyle = gr;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        ctx.stroke();
      });
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.9);
      halo.addColorStop(0, rgba(GLOW, 0.16 * toLev));
      halo.addColorStop(1, rgba(GLOW, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(cx - S, cy - S, S * 2, S * 2);
    }

    /* the fragments that make up the noise */
    const wa = 0.5 * (1 - toOrder);
    if (wa > 0.01) {
      ctx.textBaseline = 'middle';
      words.forEach((w) => {
        let x = (w.x + w.vx * t + Math.sin(t * 0.4 + w.ph) * 30) % (W + 160);
        if (x < -160) x += W + 160;
        if (!mobile && x < W * 0.44) x += W * 0.56;
        const y = w.y + w.vy * Math.sin(t * 0.3 + w.ph) * 4;
        ctx.font = `300 ${w.size}px "JetBrains Mono", monospace`;
        ctx.fillStyle = rgba(CREAM, wa * (0.55 + 0.45 * Math.sin(t * 0.9 + w.ph) ** 2));
        ctx.fillText(w.w, x, y);
      });
    }

    ctx.globalCompositeOperation = 'lighter';

    /* noise that never finds a place: it simply goes away */
    const ea = 0.55 * (1 - smooth(0.18, 0.4, v));
    if (ea > 0.01) {
      ctx.fillStyle = rgba(CREAM, ea);
      extras.forEach((e) => {
        const x = ((e.nx + e.vx * t + Math.sin(t * e.f + e.ph) * e.amp) % W + W) % W;
        const y = ((e.ny + e.vy * t + Math.cos(t * e.f * 0.8 + e.ph) * e.amp) % H + H) % H;
        ctx.fillRect(x, y, 1.4, 1.4);
      });
    }

    /* the pages stay, faintly, as the source of the light */
    if (toLev > 0.001) {
      const ga = 0.45 * toLev;
      ctx.fillStyle = rgba(AMBER, ga);
      const gs = mobile ? 1.8 : 2.2;
      dots.forEach((d) => ctx.fillRect(d.ox - gs / 2, d.oy - gs / 2, gs, gs));
    }

    /* the dots that become the page, then the light */
    const flow = toLev;
    dots.forEach((d) => {
      const jx = Math.sin(t * d.f + d.ph) * d.amp, jy = Math.cos(t * d.f * 0.8 + d.ph) * d.amp;
      let x = mix(d.nx + jx, d.ox, toOrder);
      let y = mix(d.ny + jy, d.oy, toOrder);
      if (flow > 0) {
        const r0 = Math.hypot(d.ox - cx, d.oy - cy);
        const run = ((d.u + t * 0.07 * d.sp) % 1);
        const r = mix(r0, r0 + run * (reach - r0), flow);
        x = mix(x, cx + Math.cos(d.ang) * r, flow);
        y = mix(y, cy + Math.sin(d.ang) * r, flow);
      }
      const settled = toOrder * (1 - flow);
      const size = mix(1.4, mobile ? 2.2 : 2.6, settled);
      const a = mix(0.5, 0.95, toOrder) * (flow > 0 ? mix(1, 0.75, flow) : 1);
      ctx.fillStyle = rgba(settled > 0.5 ? AMBER : CREAM, a);
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    });

    ctx.globalCompositeOperation = 'source-over';
  }

  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { rootMargin: '100px' }).observe(root);
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 150); });
  build();
  setStep(progress());
  requestAnimationFrame(frame);
})();
