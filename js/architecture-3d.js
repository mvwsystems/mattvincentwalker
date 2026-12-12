/* ═══════════════════════════════════════════════════════════════
   /architecture — the field model, live.

   WebGL (anchored into the page-wide scene from vincere-3d.js):
     emblem  — hero: two loops feeding each other, which stack onto
               one axis as you scroll ("the same failure at
               different altitudes")
     field   — the centrepiece: comparator core, three loops, eleven
               state nodes, signal traffic. Hover / click / drag.
               The shame slider corrupts it; patterns break a loop.
     halo    — three rings that fall into line behind the CTA

   DOM / 2D:
     scope   — a running control loop you can corrupt (Pattern A / B)
     minis   — a three-ring locator for each achievement pattern
     chrome  — progress line, section rail, label decode, tilt

   Data comes from window.VARCH (inline in architecture.html).
   ═══════════════════════════════════════════════════════════════ */
import {
  THREE, COLORS, REDUCED, FINE, createWorld, makeStars, lineMaterial, tilt,
  clamp, lerp, damp, easeOutExpo, easeInOut, rand,
} from './vincere-3d.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
if (FINE && !REDUCED) root.classList.add('fx3d');

const NODES = (window.VARCH && window.VARCH.NODES) || [];
const INDEX = {};
NODES.forEach((n, i) => { INDEX[n.id] = i; });
const RED = new THREE.Color('#c0392b');
const ROMAN = ['', 'I', 'II', 'III'];
const isMobile = () => window.innerWidth <= 640;
const fract = (x) => x - Math.floor(x);

/* ── 0. SHAME — one value the whole page listens to ────────── */
const shame = { v: 0.1, subs: [], onRestore: null };
const LEVELS = {
  labels: ['Coherent', 'Degrading', 'Corrupted', 'Collapsed'],
  colors: ['#c8935a', '#c87020', '#c0392b', '#922b21'],
  status: ['System Coherent', 'Comparator Degrading', 'Comparator Corrupted', '⚠ Viability Constraint'],
};
const nodeHealth = (n, s) => (n.isCentral ? 1 - s : 1 - s * (n.loop === 1 ? 0.85 : n.loop === 2 ? 0.65 : 0.45));

(function shameUI() {
  const slider = $('#shameSlider');
  if (!slider) return;
  const fill = $('#spFill'), thumb = $('#spThumb'), lbl = $('#shameLabel');
  const st = $('#statusText'), dot = $('#statusDot'), restore = $('#restoreBtn'), stage = $('#arch-stage');
  let anim = 0;
  const apply = (val) => {
    shame.v = val / 100;
    root.style.setProperty('--shame', shame.v.toFixed(3));
    fill.style.width = thumb.style.left = val + '%';
    const idx = val < 20 ? 0 : val < 50 ? 1 : val < 80 ? 2 : 3;
    lbl.textContent = LEVELS.labels[idx];
    lbl.style.color = LEVELS.colors[idx];
    st.textContent = LEVELS.status[idx];
    st.style.color = dot.style.background = LEVELS.colors[idx];
    thumb.style.background = idx ? LEVELS.colors[idx] : '#daa76a';
    thumb.style.boxShadow = `0 0 14px ${LEVELS.colors[idx]}`;
    stage.dataset.level = idx;
    if (restore) restore.classList.toggle('show', val >= 20);
    $$('.arc-node-card').forEach((c) => c.classList.toggle('shame-corrupted', shame.v > 0.35));
    shame.subs.forEach((f) => f(shame.v));
  };
  slider.addEventListener('input', () => {
    cancelAnimationFrame(anim);
    stage.classList.add('touched');
    apply(+slider.value);
  });
  if (restore) {
    restore.addEventListener('click', () => {
      cancelAnimationFrame(anim);
      const from = +slider.value, start = performance.now(), D = REDUCED ? 1 : 1500;
      const step = (now) => {
        const p = clamp((now - start) / D, 0, 1);
        const val = Math.round(lerp(from, 10, easeInOut(p)));
        slider.value = val;
        apply(val);
        if (p < 1) anim = requestAnimationFrame(step);
        else if (shame.onRestore) shame.onRestore();
      };
      anim = requestAnimationFrame(step);
    });
  }
  apply(+slider.value);
})();

/* ── builders ──────────────────────────────────────────────── */
/* Light only. Stock additive blending also writes alpha, so on this transparent,
   page-wide canvas anything dim would paint as a dark mark over the page. */
const pure = (m) => {
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneFactor;
  m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  return m;
};
const additive = (color, opacity = 1) => pure(new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, depthTest: false, depthWrite: false,
}));
const lineMat = (opts) => pure(lineMaterial(opts));

/** a wireframe solid drawn with real tubes, so it holds up at any pixel density */
function tubes(geometry, radius, color, opacity = 1) {
  const g = new THREE.Group();
  const pos = new THREE.EdgesGeometry(geometry).attributes.position;
  const mat = additive(color, opacity);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pos.count; i += 2) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 5, 1, true), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    g.add(m);
  }
  g.userData.mat = mat;
  return g;
}

/** instrument ticks around a ring of radius r (in the XY plane) */
function tickRing(r, color, per = 64, opacity = 0.3) {
  const tp = [], n = Math.max(12, Math.round(r * per));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r0 = r * (i % 6 === 0 ? 0.945 : 0.974);
    tp.push(Math.cos(a) * r0, Math.sin(a) * r0, 0, Math.cos(a) * r, Math.sin(a) * r, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
  return new THREE.LineSegments(geo, lineMat({ color, opacity }));
}

const torus = (r, tube, color, arc = Math.PI * 2) =>
  new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 220, arc), additive(color.clone()));

/* ── 1. HERO EMBLEM — two loops, one failure ───────────────── */
function emblem(world) {
  const host = $('#s-diagnosis');
  if (!host) return;
  const railEl = document.createElement('div');
  railEl.className = 'diag-emblem-rail';
  railEl.setAttribute('aria-hidden', 'true');
  railEl.innerHTML = '<div class="diag-emblem"><span class="de-tag">Internal</span><span class="de-tag">External</span></div>';
  host.prepend(railEl);
  const slot = railEl.firstChild;
  const tags = $$('.de-tag', slot);
  const cols = [$('.diag-col.yes'), $('.diag-col:not(.yes)')];

  const R = 0.5, LIFT = 0.36, N = 96;
  const g = new THREE.Group(), base = new THREE.Group();
  g.add(base);
  const mk = (color) => {
    const grp = new THREE.Group();
    const m = torus(R, 0.0065, color);
    const tk = tickRing(R, color, 70, 0.3);
    grp.add(m, tk);
    base.add(grp);
    return { grp, mat: m.material, tk: tk.material, color, hot: 0, c: new THREE.Vector3(), tan: new THREE.Vector3() };
  };
  const A = mk(COLORS.amber);                     // internal
  const B = mk(new THREE.Color('#a59a84'));       // external
  cols.forEach((el, i) => {
    if (!el) return;
    const ring = i ? B : A;
    el.addEventListener('pointerenter', () => { ring.on = 1; });
    el.addEventListener('pointerleave', () => { ring.on = 0; });
  });

  const axisGeo = new THREE.BufferGeometry();
  axisGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.82, 0, 0, 0.82], 3));
  const axis = new THREE.Line(axisGeo, lineMat({ color: COLORS.glow, opacity: 0 }));
  base.add(axis);

  const layer = new THREE.Group();
  world.scene.add(layer);
  const motes = makeStars(N, { maxPx: 70 });
  const hubs = makeStars(2, { maxPx: 500 });
  hubs.setColor(0, COLORS.amber); hubs.setColor(1, COLORS.amber); hubs.touch('color');
  const linkGeo = new THREE.BufferGeometry();
  const linkPos = new Float32Array(6);
  linkGeo.setAttribute('position', new THREE.BufferAttribute(linkPos, 3));
  const link = new THREE.Line(linkGeo, lineMat({ color: COLORS.glow, opacity: 0 }));
  link.frustumCulled = false;
  layer.add(motes.points, hubs.points, link);
  for (let i = 0; i < N; i++) {
    motes.setColor(i, COLORS.cream.clone().lerp(COLORS.glow, rand(i * 4.4)));
    motes.size[i] = 0.028 + rand(i * 2.7) * 0.05;
  }
  motes.touch('color', 'size');

  let S = 1, p = 0, t0 = -1;
  const anchor = world.anchor(slot, g, (r, u) => { S = Math.min(r.width, r.height) * u * 0.5; g.scale.setScalar(S); });
  const v = new THREE.Vector3(), scr = { x: 0, y: 0 };

  world.onFrame((t, dt) => {
    layer.visible = anchor.on;
    if (!anchor.on) return;
    if (t0 < 0) t0 = t;
    const e = (REDUCED ? 1 : easeOutExpo(clamp((t - t0 - 0.5) / 2.4, 0, 1))) * (world.W <= 900 ? 0.3 : 1);
    const goal = clamp(window.scrollY / Math.max(260, host.offsetHeight * 0.4), 0, 1);
    p += (goal - p) * (REDUCED ? 1 : damp(2.6, dt));
    const q = p * p * (3 - 2 * p);
    const tt = REDUCED ? 1.2 : t;
    const loose = 1 - q;

    base.rotation.set(-1.08 + world.pointer.y * 0.12 + q * 0.16, 0.32 * loose + world.pointer.x * 0.22, 0.1 * loose);
    base.scale.setScalar((world.W <= 900 ? 1 : 0.6 + 0.4 * e) * (1 - q * 0.14));
    A.grp.position.set(-R * loose, 0, -LIFT * q);
    B.grp.position.set(R * loose, 0, LIFT * q);
    A.grp.rotation.set(Math.sin(tt * 0.6) * 0.34 * loose, 0, 0);
    B.grp.rotation.set(Math.sin(tt * 0.47 + 2) * -0.4 * loose, 0, Math.PI * loose);
    g.updateWorldMatrix(true, true);

    [A, B].forEach((ring, i) => {
      ring.hot += ((ring.on || 0) - ring.hot) * damp(7, dt);
      const other = (i ? A : B).hot;
      const b = e * (0.62 + q * 0.5 + ring.hot * 0.9) * (1 - other * 0.45);
      ring.mat.color.copy(ring.color).lerp(COLORS.amber, q).lerp(COLORS.white, ring.hot * 0.25).multiplyScalar(b);
      ring.tk.opacity = 0.32 * b;
      ring.c.set(0, 0, 0).applyMatrix4(ring.grp.matrixWorld);
      ring.tan.set(R, 0, 0).applyMatrix4(ring.grp.matrixWorld);
      hubs.pos[i * 3] = ring.c.x; hubs.pos[i * 3 + 1] = ring.c.y; hubs.pos[i * 3 + 2] = ring.c.z;
      hubs.size[i] = 0.5 + q * 0.5 + ring.hot * 0.5;
      hubs.alpha[i] = e * (0.07 + q * 0.12 + ring.hot * 0.12);
      world.toScreen(ring.c, scr);
      const tag = tags[i];
      tag.style.transform = `translate3d(${(scr.x - anchor.rect.left).toFixed(1)}px,${(scr.y - anchor.rect.top).toFixed(1)}px,0) translate(-50%,-50%)`;
      tag.style.opacity = (e * (0.5 + ring.hot * 0.5)).toFixed(2);
    });
    hubs.touch('pos', 'size', 'alpha');
    hubs.material.uniforms.uGroupScale.value = S;

    axis.material.opacity = q * q * 0.5 * e;
    linkPos[0] = A.tan.x; linkPos[1] = A.tan.y; linkPos[2] = A.tan.z;
    linkPos[3] = B.tan.x; linkPos[4] = B.tan.y; linkPos[5] = B.tan.z;
    linkGeo.attributes.position.needsUpdate = true;
    link.material.opacity = q * 0.55 * e;

    /* the stream: once round A, across, once round B the other way, and back */
    const LC = Math.PI * 2 * R, LL = 2 * LIFT * q, total = 2 * LC + 2 * LL;
    for (let i = 0; i < N; i++) {
      let d = fract(i / N + rand(i * 9.3) * 0.012 + tt * 0.045) * total;
      if (d < LC) v.set(Math.cos(d / R) * R, Math.sin(d / R) * R, 0).applyMatrix4(A.grp.matrixWorld);
      else if ((d -= LC) < LL) v.copy(A.tan).lerp(B.tan, d / LL);
      else if ((d -= LL) < LC) v.set(Math.cos(-d / R) * R, Math.sin(-d / R) * R, 0).applyMatrix4(B.grp.matrixWorld);
      else v.copy(B.tan).lerp(A.tan, (d - LC) / Math.max(LL, 1e-4));
      motes.pos[i * 3] = v.x; motes.pos[i * 3 + 1] = v.y; motes.pos[i * 3 + 2] = v.z;
      motes.alpha[i] = e * (0.3 + 0.6 * rand(i * 6.1));
    }
    motes.touch('pos', 'alpha');
    motes.material.uniforms.uGroupScale.value = S;
  });
}

/* ── 2. THE FIELD — the architecture itself ────────────────── */
function field(world) {
  const stage = $('#arch-stage'), el = $('#arch-field'), nodeLayer = $('#arch-nodes');
  if (!stage || !el || !nodeLayer || !NODES.length) return null;

  const LOOP_R = [0, 0.47, 0.76, 1];
  const SPEED = [0, 0.11, 0.05, 0.022];            // rad / s — fast, mid, slow
  const LEAN = [0, 0.05, 0.13, 0.2];
  const TONE = [COLORS.glow, COLORS.amber, new THREE.Color('#b07840'), new THREE.Color('#8a6a3e')];
  const TRAIL = 14, PHANTOM = 3;

  /* scene graph: g (anchored, scaled) > base (pitch) > spin (user) > rings */
  const g = new THREE.Group(), base = new THREE.Group(), spin = new THREE.Group();
  g.add(base); base.add(spin);

  const rings = [null];
  for (let k = 1; k <= 3; k++) {
    const grp = new THREE.Group();
    const full = torus(LOOP_R[k], 0.0042, TONE[k]);
    const gap = torus(LOOP_R[k], 0.0042, TONE[k], 5.05);
    gap.material = full.material; gap.visible = false;
    const tk = tickRing(LOOP_R[k], TONE[k], 66, 0.3);
    grp.add(full, gap, tk);
    spin.add(grp);
    rings.push({ k, grp, full, gap, tk: tk.material, mat: full.material, color: TONE[k], flash: 0, hot: 0, broken: 0, isBroken: false });
  }

  /* polar grid — the "field" the loops sit in */
  (function grid() {
    const p = [];
    [0.2, 0.615, 0.88, 1.16].forEach((r) => {
      for (let i = 0; i < 96; i++) {
        const a = (i / 96) * Math.PI * 2, b = ((i + 1) / 96) * Math.PI * 2;
        p.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(b) * r, Math.sin(b) * r, 0);
      }
    });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      p.push(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0, Math.cos(a) * 1.16, Math.sin(a) * 1.16, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    const m = new THREE.LineSegments(geo, lineMat({ color: COLORS.dim, opacity: 0 }));
    spin.add(m);
    rings.grid = m.material;
  })();

  /* evaluation waves that travel outward from the comparator */
  const waves = [0, 1].map(() => {
    const m = torus(1, 0.0028, COLORS.glow);
    m.visible = false;
    spin.add(m);
    return m;
  });

  /* the comparator core: an octahedral shell whose eight faces can come apart */
  const core = new THREE.Group();
  spin.add(core);
  const shellMat = additive(COLORS.glow.clone());
  const shards = [];
  (function shell() {
    const pos = new THREE.OctahedronGeometry(0.118).attributes.position;
    const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const up = new THREE.Vector3(0, 1, 0);
    for (let f = 0; f < pos.count / 3; f++) {
      P.forEach((p, j) => p.fromBufferAttribute(pos, f * 3 + j));
      const grp = new THREE.Group();
      const n = P[0].clone().add(P[1]).add(P[2]).normalize();
      for (let j = 0; j < 3; j++) {
        const a = P[j], b = P[(j + 1) % 3];
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, a.distanceTo(b), 5, 1, true), shellMat);
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
        grp.add(m);
      }
      core.add(grp);
      shards.push({ grp, n, ax: new THREE.Vector3(rand(f * 3.1) - 0.5, rand(f * 5.7) - 0.5, rand(f * 8.3) - 0.5).normalize(), ph: rand(f * 2.2) * 6 });
    }
  })();
  const heart = tubes(new THREE.OctahedronGeometry(0.056), 0.0032, COLORS.white.clone(), 1);
  core.add(heart);

  /* everything positioned in world space lives in `layer` */
  const layer = new THREE.Group();
  world.scene.add(layer);

  const discGeo = new THREE.CircleGeometry(1, 40);
  const rimGeo = new THREE.RingGeometry(1.62, 1.74, 64);
  const col = (a) => new THREE.Color(a[0] / 255, a[1] / 255, a[2] / 255);

  const items = NODES.map((n, i) => {
    const size = n.isCentral ? 0.062 : (n.radius / 340) * 0.92;
    const disc = new THREE.Mesh(discGeo, additive(new THREE.Color()));
    const rim = new THREE.Mesh(rimGeo, additive(new THREE.Color()));
    if (n.isCentral) disc.visible = false;
    layer.add(disc, rim);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nd' + (n.isCentral ? ' nd-core' : '');
    btn.dataset.id = n.id;
    btn.setAttribute('aria-label', `${n.label} — ${n.type}`);
    btn.innerHTML = `<i></i><span>${n.label}</span>`;
    nodeLayer.appendChild(btn);
    return {
      n, i, loop: n.loop, size, disc, rim, btn,
      good: col(n.baseColor), bad: col(n.shameColor), c: new THREE.Color(),
      world: new THREE.Vector3(), sx: 0, sy: 0, hot: 0, op: -1, hex: '', links: new Set(),
    };
  });

  const conns = [];
  items.forEach((it) => (it.n.connections || []).forEach((id) => {
    const j = INDEX[id];
    if (j == null) return;
    conns.push({ a: it.i, b: j, ph: rand(conns.length * 3.3 + 1), flip: rand(conns.length * 7.7 + 2) });
    it.links.add(j); items[j].links.add(it.i);
  }));
  const orbiters = items.filter((it) => !it.n.isCentral);
  const L1 = items.filter((it) => it.loop === 1);

  const glow = makeStars(items.length * 2, { maxPx: 700 });
  const trail = makeStars(orbiters.length * TRAIL, { maxPx: 60 });
  const sig = makeStars(conns.length * 2 + L1.length * PHANTOM, { maxPx: 80 });
  const lineGeo = new THREE.BufferGeometry();
  const linePos = new Float32Array(conns.length * 6), lineCol = new Float32Array(conns.length * 6);
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
  const lines = new THREE.LineSegments(lineGeo, lineMat({ vertexColors: true }));
  lines.frustumCulled = false;
  layer.add(lines, trail.points, sig.points, glow.points);

  const dust0 = world.dust ? Float32Array.from(world.dust.color) : null;

  /* ── state ── */
  let S = 1, px = 1, zoom = 1, zoomT = 1, scrollPitch = 0;
  let pitch = -1.08, pitchT = -1.08, spinA = 0.3, spinT = 0.3;
  let hover = null, pin = null, hl = 0, lastFocus = -2;
  let dragging = false, moved = 0, lx = 0, ly = 0, downOnStage = false;
  let t0 = -1, simT = 0, simK = 1, sm = shame.v, tint = -1, wavePh = 0.2, burst = 0;
  const E = [0, 0, 0, 0];
  const api = { onFocus: null };

  const anchor = world.anchor(el, g, (r, u) => {
    const mid = (r.top + r.height / 2) / world.H;
    const near = clamp(1 - Math.abs(mid - 0.5) * 1.5, 0, 1);
    const small = r.width <= 640;
    px = Math.min(r.width * (small ? 0.43 : 0.31), r.height * (small ? 0.46 : 0.54)) * zoom * (REDUCED ? 1 : 0.84 + 0.16 * near);
    S = px * u;
    g.scale.setScalar(S);
    g.position.y += (small ? 34 : 14) * u;
    scrollPitch = REDUCED ? 0 : (mid - 0.5) * 0.32;
  });

  /* ── detail panel ── */
  const ui = {
    panel: $('#detail'), name: $('#dName'), type: $('#dType'), desc: $('#dDesc'),
    shame: $('#dShame'), fill: $('#dHealthFill'), pct: $('#dHealthPct'),
  };
  function showDetail(i) {
    if (!ui.panel) return;
    if (i < 0) { ui.panel.classList.remove('visible'); return; }
    const it = items[i], n = it.n;
    ui.name.textContent = n.label;
    ui.type.textContent = n.type;
    ui.desc.textContent = n.desc;
    ui.shame.textContent = n.shameEffect;
    healthUI(it);
    /* the panel takes whichever side the node is not on */
    ui.panel.classList.toggle('left', it.sx > (anchor.rect ? anchor.rect.width : window.innerWidth) * 0.56);
    ui.panel.classList.add('visible');
  }
  function healthUI(it) {
    const h = nodeHealth(it.n, shame.v);
    const c = it.good.clone().lerp(it.bad, shame.v * 0.8).getStyle();
    ui.fill.style.width = Math.round(h * 100) + '%';
    ui.fill.style.background = c;
    if (ui.pct) ui.pct.textContent = Math.round(h * 100) + '%';
    ui.panel.style.setProperty('--tone', c);
  }
  shame.subs.push(() => { const f = focusIndex(); if (f >= 0) healthUI(items[f]); });
  shame.onRestore = () => { burst = 1; wavePh = 0; rings.forEach((r) => { if (r) r.flash = 1; }); };

  const focusIndex = () => { const id = hover != null ? hover : pin; return id == null ? -1 : INDEX[id]; };

  /* ── interaction ── */
  items.forEach((it) => {
    const b = it.btn;
    b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') hover = it.n.id; });
    b.addEventListener('pointerleave', () => { if (hover === it.n.id) hover = null; });
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) hover = it.n.id; });
    b.addEventListener('blur', () => { if (hover === it.n.id) hover = null; });
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (moved > 5) return;
      pin = pin === it.n.id ? null : it.n.id;
      if (pin && api.onFocus) api.onFocus(pin);
    });
  });
  const inert = '#shame-panel, #loop-legend, #detail, #break-chip, #status-bar';
  stage.addEventListener('pointerdown', (e) => {
    downOnStage = !e.target.closest(inert);
    if (!downOnStage || (e.pointerType === 'mouse' && e.button !== 0)) { downOnStage = false; return; }
    moved = 0; lx = e.clientX; ly = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (!downOnStage) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 5 && !dragging) { dragging = true; stage.classList.add('dragging', 'dragged'); }
    if (!dragging) return;
    spinT += dx * 0.0055;
    if (e.pointerType !== 'touch') pitchT = clamp(pitchT + dy * 0.004, -1.3, -0.2);
  }, { passive: true });
  const release = () => { downOnStage = false; if (dragging) { dragging = false; stage.classList.remove('dragging'); } };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  stage.addEventListener('click', (e) => {
    if (moved > 5 || e.target.closest(inert) || e.target.closest('.nd')) return;
    pin = null;
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') pin = null; });
  stage.addEventListener('wheel', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;       // plain scroll keeps scrolling the page
    e.preventDefault();
    zoomT = clamp(zoomT * (e.deltaY > 0 ? 0.94 : 1.06), 0.6, 2.2);
  }, { passive: false });

  $$('#loop-legend [data-loop], .loop-card[data-loop]').forEach((b) => {
    const k = +b.dataset.loop;
    const on = () => { hl = k; }, off = () => { if (hl === k) hl = 0; };
    b.addEventListener('pointerenter', on); b.addEventListener('pointerleave', off);
    b.addEventListener('focus', on); b.addEventListener('blur', off);
  });

  /* ── public: patterns break loops, the carousel pins nodes ── */
  api.focus = (id) => { pin = id; };
  api.breakLoops = (list) => { rings.forEach((r) => { if (r) r.isBroken = list.includes(r.k); }); };

  /* labels give way to whichever is in front (or in focus) */
  const order = items.slice(), placed = [];
  function declutter(f) {
    const small = px < 190;
    order.sort((a, b) => (b.i === f) - (a.i === f) || (b.n.isCentral ? 1 : 0) - (a.n.isCentral ? 1 : 0) || b.world.z - a.world.z);
    placed.length = 0;
    /* every node body is an obstacle; so is every label already placed */
    for (const it of order) placed.push({ x: it.sx, y: it.sy, hw: (it.rpx || 10) + 4, hh: (it.rpx || 10) + 4, own: it });
    for (const it of order) {
      const hw = it.n.label.length * (small ? 3.4 : 4.1) + 8, y = it.sy + (it.rpx || 10) + (it.n.isCentral ? 27 : 20);
      let clash = false;
      for (const p of placed) if (p.own !== it && Math.abs(p.x - it.sx) < p.hw + hw && Math.abs(p.y - y) < p.hh + 7) { clash = true; break; }
      if (!clash) placed.push({ x: it.sx, y, hw, hh: 7 });
      if (clash !== it.clash) { it.clash = clash; it.btn.classList.toggle('nd-clash', clash); }
    }
  }

  /* ── frame ── */
  const v = new THREE.Vector3(), c = new THREE.Color(), origin = new THREE.Vector3();
  const scr = { x: 0, y: 0 };
  const ease = (x) => easeOutExpo(clamp(x, 0, 1));

  world.onFrame((t, dt) => {
    layer.visible = anchor.on;
    if (!anchor.on) return;
    const rect = anchor.rect;
    if (t0 < 0 && rect.top < world.H * 0.72 && rect.bottom > world.H * 0.3) { t0 = t; stage.classList.add('live'); }
    const it0 = REDUCED ? (t0 < 0 ? 0 : 99) : (t0 < 0 ? 0 : t - t0);
    E[0] = ease((it0 - 0.1) / 1.5);
    for (let k = 1; k <= 3; k++) E[k] = ease((it0 - 0.4 - k * 0.42) / 1.9);
    const eNet = clamp((it0 - 2.3) / 1.4, 0, 1);

    const f = focusIndex();
    if (f !== lastFocus) {
      lastFocus = f;
      showDetail(f);
      items.forEach((it) => it.btn.classList.toggle('is-on', it.i === f));
    }

    /* smoothed inputs */
    sm += (shame.v - sm) * damp(5, dt);
    const s = sm;
    zoom += (zoomT - zoom) * damp(8, dt);
    if (!dragging && f < 0 && !REDUCED) spinT += dt * 0.025;
    spinA += (spinT - spinA) * damp(dragging ? 14 : 5, dt);
    pitch += (pitchT - pitch) * damp(dragging ? 14 : 5, dt);
    simK += ((f >= 0 || dragging ? 0.12 : 1) - simK) * damp(4, dt);
    if (!REDUCED) simT += dt * simK;
    burst *= Math.exp(-dt * 1.5);
    const tt = REDUCED ? 14 : simT;
    const flick = REDUCED ? 0.5 : rand(Math.floor(t * 16));

    const quake = REDUCED ? 0 : Math.max(0, s - 0.72) * 0.02;
    base.rotation.set(
      pitch + scrollPitch + world.pointer.y * 0.06 + Math.sin(t * 31) * quake,
      world.pointer.x * 0.12 + Math.sin(t * 27 + 1) * quake, 0,
    );
    spin.rotation.z = spinA;

    /* rings */
    for (let k = 1; k <= 3; k++) {
      const r = rings[k];
      r.flash *= Math.exp(-dt * 2.4);
      r.hot += ((hl === k ? 1 : 0) - r.hot) * damp(8, dt);
      r.broken += ((r.isBroken ? 1 : 0) - r.broken) * damp(4, dt);
      const lean = LEAN[k] + s * 0.42 * Math.sin(t * (0.9 + k * 0.23) + k * 2) + r.broken * 0.22 * Math.sin(t * 1.7 + k);
      const pr = tt * 0.05 * (k % 2 ? 1 : -1) + k * 2.1;
      r.grp.rotation.set(lean * Math.cos(pr), lean * Math.sin(pr), (1 - E[k]) * -2.4 + r.broken * t * 0.12);
      r.grp.scale.setScalar(0.3 + 0.7 * E[k]);
      const showGap = r.broken > 0.5;
      r.full.visible = !showGap; r.gap.visible = showGap;
      const dimmed = hl && hl !== k ? 0.3 : 1;
      const stutter = 1 - r.broken * (0.45 + 0.4 * (rand(Math.floor(t * 13) + k * 9) > 0.55 ? 1 : 0));
      const b = E[k] * (0.6 + r.flash * 1.1 + r.hot * 0.9 + burst * 0.8) * dimmed * stutter * (1 - s * 0.25 * flick);
      c.copy(r.color).lerp(RED, clamp(s * 0.75 + r.broken, 0, 1)).lerp(COLORS.white, clamp(r.flash * 0.35 + r.hot * 0.2, 0, 0.6));
      r.mat.color.copy(c).multiplyScalar(Math.min(b, 2.2));
      r.tk.opacity = clamp(0.3 * b, 0, 1);
      r.tk.color.copy(c);
    }
    rings.grid.opacity = 0.11 * eNet * (hl ? 0.5 : 1);
    rings.grid.color.copy(COLORS.dim).lerp(RED, s * 0.6);

    /* waves — the comparator evaluating, and the loops answering */
    wavePh += dt / lerp(5.5, 1.5, s) * (REDUCED ? 0 : 1);
    waves.forEach((m, i) => {
      const ph = fract(wavePh + i * 0.5);
      const prev = m.userData.ph == null ? ph : m.userData.ph;
      m.userData.ph = ph;
      const rad = 0.1 + ph * 1.12, was = 0.1 + prev * 1.12;
      const live = eNet > 0.99 && (i === 0 || s > 0.4) && !REDUCED;
      m.visible = live;
      if (!live) return;
      m.scale.setScalar(rad);
      c.copy(COLORS.glow).lerp(RED, s);
      const wb = Math.pow(1 - ph, 1.6) * (0.5 + s * 0.5);
      m.material.color.copy(c).multiplyScalar(wb);
      m.visible = wb > 0.02;
      if (prev < ph) for (let k = 1; k <= 3; k++) if (was < LOOP_R[k] && rad >= LOOP_R[k] && !rings[k].isBroken) rings[k].flash = Math.max(rings[k].flash, 0.75);
    });

    /* core */
    core.rotation.set(tt * 0.21 + t * 0.05, tt * 0.33 + t * 0.08, 0);
    core.scale.setScalar(0.25 + 0.75 * E[0]);
    const apart = REDUCED ? s : s * (0.85 + 0.15 * Math.sin(t * 2.1));
    shards.forEach((sh) => {
      const d = apart * (0.075 + 0.05 * Math.sin(t * 1.3 + sh.ph));
      sh.grp.position.copy(sh.n).multiplyScalar(d);
      sh.grp.quaternion.setFromAxisAngle(sh.ax, apart * 0.9 * Math.sin(t * 0.8 + sh.ph));
    });
    heart.rotation.set(-t * 0.5, t * 0.7, 0);
    c.copy(COLORS.glow).lerp(RED, s);
    shellMat.color.copy(c).multiplyScalar(E[0] * (0.95 + burst) * (1 - s * 0.35 * flick));
    heart.userData.mat.color.copy(COLORS.white).lerp(RED, s * 0.85).multiplyScalar(E[0]);

    g.updateWorldMatrix(true, true);
    origin.set(0, 0, 0).applyMatrix4(spin.matrixWorld);

    /* nodes */
    let ti = 0;
    for (const it of items) {
      const n = it.n, k = it.loop, ring = rings[k];
      const vis = n.isCentral ? E[0] : E[k] * clamp((it0 - 1.2 - k * 0.42 - (it.i % 6) * 0.07) / 0.8, 0, 1);
      const broken = ring ? ring.broken : 0;
      if (n.isCentral) it.world.copy(origin);
      else {
        const a = n.orbitalAngle + tt * SPEED[k] + broken * 0.05 * Math.sin(t * 9 + it.i);
        const j = (s * 0.045 + broken * 0.02) * (REDUCED ? 0 : 1);
        it.world.set(
          Math.cos(a) * LOOP_R[k] + Math.sin(t * 5.1 + it.i * 3) * j,
          Math.sin(a) * LOOP_R[k] + Math.cos(t * 4.3 + it.i * 2) * j,
          Math.sin(t * 3.7 + it.i) * j * 1.6,
        ).applyMatrix4(ring.grp.matrixWorld);
        /* comet trail back along the orbit */
        for (let q = 0; q < TRAIL; q++, ti++) {
          const b = a - (q + 1) * (0.016 + 0.01 / LOOP_R[k]) * (REDUCED ? 0 : 1);
          v.set(Math.cos(b) * LOOP_R[k], Math.sin(b) * LOOP_R[k], 0).applyMatrix4(ring.grp.matrixWorld);
          trail.pos[ti * 3] = v.x; trail.pos[ti * 3 + 1] = v.y; trail.pos[ti * 3 + 2] = v.z;
          const fq = 1 - q / TRAIL;
          trail.size[ti] = it.size * (0.5 + 0.9 * fq);
          trail.alpha[ti] = REDUCED ? 0 : 0.5 * fq * fq * vis * (1 - broken * 0.7) * (f >= 0 && f !== it.i ? 0.35 : 1);
          trail.color[ti * 3] = it.c.r; trail.color[ti * 3 + 1] = it.c.g; trail.color[ti * 3 + 2] = it.c.b;
        }
      }
      it.hot += ((f === it.i ? 1 : 0) - it.hot) * damp(9, dt);
      const linked = f < 0 || f === it.i || it.links.has(f);
      const dim = (linked ? 1 : 0.28) * (hl && !n.isCentral && hl !== k ? 0.3 : 1) * (1 - broken * (0.35 + 0.25 * flick));
      it.c.copy(it.good).lerp(it.bad, n.isCentral ? s : Math.min(1, s * 1.3)).lerp(RED, broken * 0.8);
      const b = vis * dim;
      it.disc.position.copy(it.world); it.rim.position.copy(it.world);
      it.disc.scale.setScalar(S * it.size * (1 + it.hot * 0.18));
      it.rim.scale.setScalar(S * it.size * (n.isCentral ? 1.3 + it.hot * 0.15 + (burst > 0.01 ? (1 - burst) * 2.2 : 0) : 1 + it.hot * 0.35));
      it.disc.material.color.copy(it.c).multiplyScalar(0.9 * b);
      const rimB = (n.isCentral ? it.hot * 0.45 + burst * burst * 1.4 : 0.4 + it.hot * 0.8) * b;
      it.rim.material.color.copy(it.c).multiplyScalar(rimB);
      it.rim.visible = rimB > 0.02;
      it.disc.visible = !n.isCentral && b > 0.02;
      const gi = it.i * 2;
      glow.pos[gi * 3] = glow.pos[gi * 3 + 3] = it.world.x;
      glow.pos[gi * 3 + 1] = glow.pos[gi * 3 + 4] = it.world.y;
      glow.pos[gi * 3 + 2] = glow.pos[gi * 3 + 5] = it.world.z;
      glow.setColor(gi, it.c);
      c.copy(it.c).lerp(COLORS.white, 0.75);
      glow.setColor(gi + 1, c);
      const beat = n.isCentral ? 1 + burst * 1.5 + (REDUCED ? 0 : Math.sin(t * (1.2 + s * 9)) * (0.06 + s * 0.2)) : 1;
      glow.size[gi] = it.size * (n.isCentral ? 15 : 7.5) * (1 + it.hot * 0.5) * beat;
      glow.alpha[gi] = b * (n.isCentral ? 0.2 : 0.16) * (1 + it.hot * 0.9) * beat;
      glow.size[gi + 1] = it.size * (n.isCentral ? 3.2 : 1.5);
      glow.alpha[gi + 1] = b * (n.isCentral ? 0.9 : 0.3);

      /* the DOM handle that sits on the node */
      world.toScreen(it.world, scr);
      it.sx = scr.x - rect.left; it.sy = scr.y - rect.top;
      const depth = clamp(0.5 + (it.world.z / S) * 0.5, 0, 1);
      const op = Math.round(vis * (f === it.i ? 1 : dim * (0.62 + 0.38 * depth)) * 50) / 50;
      it.btn.style.transform = `translate3d(${it.sx.toFixed(1)}px,${it.sy.toFixed(1)}px,0)`;
      if (op !== it.op) { it.op = op; it.btn.style.opacity = op; it.btn.style.zIndex = f === it.i ? 30 : Math.round(depth * 20); }
      const hex = it.c.getHexString();
      if (hex !== it.hex) { it.hex = hex; it.btn.style.color = '#' + hex; }
      const rpx = Math.round(it.size * px * (n.isCentral ? 2.3 : 1));
      if (rpx !== it.rpx) { it.rpx = rpx; it.btn.style.setProperty('--r', rpx + 'px'); }
    }
    declutter(f);
    trail.touch('pos', 'size', 'alpha', 'color');
    trail.material.uniforms.uGroupScale.value = S;
    glow.touch('pos', 'color', 'size', 'alpha');
    glow.material.uniforms.uGroupScale.value = S;

    /* connections + the signals that run along them */
    const sigSpeed = 0.3 + s * 0.5;
    conns.forEach((cn, ci) => {
      const A = items[cn.a], B = items[cn.b];
      const dead = Math.max(rings[A.loop] ? rings[A.loop].broken : 0, rings[B.loop] ? rings[B.loop].broken : 0);
      const lit = f < 0 ? 1 : (cn.a === f || cn.b === f ? 3.4 : 0.16);
      const loopDim = hl ? (A.loop === hl || B.loop === hl ? 1.5 : 0.2) : 1;
      const noisy = 1 - s * 0.6 * (REDUCED ? 0.5 : rand(Math.floor(t * 18) + ci * 3.1));
      const b = eNet * 0.2 * lit * loopDim * (1 - dead * 0.85) * noisy;
      c.copy(COLORS.amber).lerp(RED, s);
      linePos[ci * 6] = A.world.x; linePos[ci * 6 + 1] = A.world.y; linePos[ci * 6 + 2] = A.world.z;
      linePos[ci * 6 + 3] = B.world.x; linePos[ci * 6 + 4] = B.world.y; linePos[ci * 6 + 5] = B.world.z;
      for (let q = 0; q < 2; q++) {
        lineCol[ci * 6 + q * 3] = c.r * b; lineCol[ci * 6 + q * 3 + 1] = c.g * b; lineCol[ci * 6 + q * 3 + 2] = c.b * b;
        const si = ci * 2 + q;
        let ph = REDUCED ? 0.3 + q * 0.4 : fract(cn.ph + q * 0.5 + t * sigSpeed * (0.7 + cn.flip * 0.6));
        if (cn.flip < s * 0.75) ph = 1 - ph;                 // corrupted: the signal runs backwards
        v.copy(A.world).lerp(B.world, ph);
        const jit = s * 0.03 * S * (REDUCED ? 0 : 1);
        sig.pos[si * 3] = v.x + Math.sin(t * 23 + si) * jit;
        sig.pos[si * 3 + 1] = v.y + Math.cos(t * 19 + si * 2) * jit;
        sig.pos[si * 3 + 2] = v.z;
        sig.size[si] = 0.03 + s * 0.012;
        sig.alpha[si] = Math.sin(ph * Math.PI) * 0.8 * eNet * Math.min(lit, 1.3) * loopDim * (1 - dead);
        sig.setColor(si, c.copy(COLORS.glow).lerp(RED, s));
      }
    });
    /* phantom error signals: the corrupted comparator shouting at Loop I */
    L1.forEach((it, li) => {
      for (let q = 0; q < PHANTOM; q++) {
        const si = conns.length * 2 + li * PHANTOM + q;
        const ph = fract(rand(si * 1.9) + t * (1.1 + rand(si) * 0.9));
        v.copy(origin).lerp(it.world, ph * 1.12);
        sig.pos[si * 3] = v.x + Math.sin(t * 31 + si) * 0.02 * S;
        sig.pos[si * 3 + 1] = v.y + Math.cos(t * 29 + si) * 0.02 * S;
        sig.pos[si * 3 + 2] = v.z;
        sig.size[si] = 0.045;
        sig.alpha[si] = REDUCED ? 0 : clamp((s - 0.18) / 0.5, 0, 1) * (1 - ph) * 0.9 * eNet * (f >= 0 && f !== it.i && f !== 0 ? 0.25 : 1);
        sig.setColor(si, c.set('#ff5a3c'));
      }
    });
    lineGeo.attributes.position.needsUpdate = true;
    lineGeo.attributes.color.needsUpdate = true;
    sig.touch('pos', 'size', 'alpha', 'color');
    sig.material.uniforms.uGroupScale.value = S;

    /* the air itself reddens */
    if (dust0 && Math.abs(s - tint) > 0.012) {
      tint = s;
      const d = world.dust, k = s * 0.85;
      for (let i = 0; i < d.count; i++) {
        d.color[i * 3] = lerp(dust0[i * 3], 0.82, k * 0.6);
        d.color[i * 3 + 1] = lerp(dust0[i * 3 + 1], 0.2, k);
        d.color[i * 3 + 2] = lerp(dust0[i * 3 + 2], 0.14, k);
      }
      d.touch('color');
    }
  });

  return api;
}

/* ── 3. CTA HALO — three rings find one plane ──────────────── */
function halo(world) {
  const el = $('.cta-headline'), sec = $('#s-cta');
  if (!el || !sec) return;
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const tones = [COLORS.amber, new THREE.Color('#a3987f'), new THREE.Color('#7a7062')];
  const rings = [0.5, 0.74, 1].map((r, i) => {
    const grp = new THREE.Group();
    const m = torus(r, 0.0034, tones[i]);
    const tk = tickRing(r, tones[i], 60, 0.3);
    const dot = makeStars(14, { maxPx: 160 });
    for (let q = 0; q < 14; q++) dot.setColor(q, tones[i].clone().lerp(COLORS.white, q === 0 ? 0.7 : 0.2));
    dot.touch('color');
    grp.add(m, tk, dot.points);
    body.add(grp);
    return { grp, mat: m.material, tk: tk.material, dot, r, color: tones[i] };
  });
  let S = 1, p = 0, pulse = 0, done = false;
  const anchor = world.anchor(el, g, (r, u) => {
    S = Math.min(430, world.W * 0.46, world.H * 0.58) * u;
    g.scale.setScalar(S);
  });
  world.onFrame((t, dt) => {
    if (!anchor.on) return;
    const r = anchor.rect;
    const mid = (r.top + r.height / 2) / world.H;
    const goal = REDUCED ? 1 : clamp((0.95 - mid) / 0.4, 0, 1);
    p += (goal - p) * damp(2.2, dt);
    const loose = 1 - p * p * (3 - 2 * p);
    const tt = REDUCED ? 0 : t;
    body.rotation.set(-0.62 + world.pointer.y * 0.12, world.pointer.x * 0.2, 0);
    if (p > 0.97 && !done) { done = true; pulse = 1; sec.classList.add('aligned'); }
    if (p < 0.5 && done) { done = false; sec.classList.remove('aligned'); }
    pulse *= Math.exp(-dt * 1.4);
    rings.forEach((R, i) => {
      R.grp.rotation.set(
        loose * (1.2 * Math.sin(tt * 0.5 + i * 2.2) + (i - 1) * 0.7),
        loose * (1.1 * Math.cos(tt * 0.42 + i * 1.7) + (1 - i) * 0.5),
        tt * (0.06 + i * 0.03) * (i % 2 ? -1 : 1),
      );
      const b = (0.11 + p * 0.11 + pulse * 0.6) * (1 - i * 0.14);
      R.mat.color.copy(R.color).multiplyScalar(b);
      R.tk.opacity = 0.9 * b;
      const a = tt * (0.55 - i * 0.15) + i * 2;
      for (let q = 0; q < 14; q++) {
        const ang = a - q * 0.05 * (REDUCED ? 0 : 1), fq = 1 - q / 14;
        R.dot.pos[q * 3] = Math.cos(ang) * R.r; R.dot.pos[q * 3 + 1] = Math.sin(ang) * R.r; R.dot.pos[q * 3 + 2] = 0;
        R.dot.size[q] = q === 0 ? 0.1 : 0.05 * fq + 0.012;
        R.dot.alpha[q] = (q === 0 ? 1 : 0.45 * fq * fq) * clamp(b * 3.2, 0, 1) * (REDUCED && q > 0 ? 0 : 1);
      }
      R.dot.touch('pos', 'size', 'alpha');
      R.dot.material.uniforms.uGroupScale.value = S;
    });
  });
}

/* ── 4. THE SCOPE — a control loop you can corrupt ─────────── */
function scope() {
  const host = $('#scope'), cv = $('#scopeCanvas');
  if (!host || !cv) return;
  const ctx = cv.getContext('2d');
  const btns = $$('.scope-modes button', host), rows = $$('.failure-row[data-mode]');
  const ui = { eff: $('#scopeEffort'), err: $('#scopeError'), ret: $('#scopeReturns'), third: $('#scopeThird') };
  const RETURNS = { ok: '“on track.”', a: '“never enough.”', b: '“why bother.”' };
  const THIRD = { ok: 'Perceived', a: 'Perceived', b: 'Reference, as doubted' };

  const N = 420, STEP = 1 / 60;
  const ref = new Float32Array(N), act = new Float32Array(N), per = new Float32Array(N), dbt = new Float32Array(N);
  let head = 0, mode = 'ok', pinned = 'ok';
  const st = { t: 0, x: 0.5, vel: 0, r: 0.56, rd: 0.56, bias: 0, eff: 0, err: 0, n: 0 };

  function step() {
    const dt = STEP;
    st.t += dt;
    const target = 0.55 + 0.15 * Math.sign(Math.sin((st.t * Math.PI * 2) / 7.5));
    st.r += (target - st.r) * dt * 7;
    st.n += (Math.random() - 0.5 - st.n * 0.5) * 0.3;
    let k = 30, damping = 10, drift = 0, seen = st.x, goal = st.r;
    if (mode === 'a') {
      /* perceived state worse than actual: the gap never closes, so the push never stops */
      const want = 0.17 + 0.07 * Math.sin(st.t * 2.6) + 0.05 * Math.sin(st.t * 6.3 + 1) + st.n * 0.09;
      st.bias += (want - st.bias) * dt * 9;
      k = 64; damping = 6;
    } else st.bias += (0 - st.bias) * dt * 4;
    seen = st.x - st.bias;
    if (mode === 'b') {
      /* the reference itself is doubted: it sinks to meet you, and the push dies */
      st.rd += (st.x - 0.09 - st.rd) * dt * 1.4;
      k = 5; damping = 5; drift = -0.1;
    } else st.rd += (st.r - st.rd) * dt * 3.5;
    goal = st.rd;
    const u = k * (goal - seen);
    st.vel += (u - damping * st.vel + drift) * dt;
    st.x = clamp(st.x + st.vel * dt, 0.1, 0.94);
    if (st.x <= 0.1 || st.x >= 0.94) st.vel = 0;
    st.eff += (clamp(Math.abs(u) / 6.5, 0, 1) - st.eff) * dt * 2.2;
    st.err += (clamp(Math.abs(st.r - st.x) / 0.32, 0, 1) - st.err) * dt * 2.2;
  }
  function push() {
    ref[head] = st.r; act[head] = st.x; per[head] = st.x - st.bias; dbt[head] = st.rd;
    head = (head + 1) % N;
  }
  for (let i = 0; i < N * 2; i++) { step(); if (i % 2) push(); }

  let W = 0, H = 0, dpr = 1;
  function size() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  const Y = (val) => H - 14 - val * (H - 28);
  function trace(buf, color, width, dash, glowPx) {
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * (W - 18), y = Y(buf[(head + i) % N]);
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.setLineDash(dash || []);
    ctx.lineWidth = width; ctx.strokeStyle = color;
    ctx.shadowColor = color; ctx.shadowBlur = glowPx || 0;
    ctx.stroke();
    ctx.shadowBlur = 0; ctx.setLineDash([]);
  }
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    /* graticule, drifting with the signal */
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(200,147,90,0.07)';
    ctx.beginPath();
    for (let j = 1; j < 4; j++) { const y = Math.round((H / 4) * j) + 0.5; ctx.moveTo(0, y); ctx.lineTo(W, y); }
    const gapX = (W - 18) / 7, off = (st.t * (W - 18) / 14) % gapX;
    for (let x = W - 18 - off; x > 0; x -= gapX) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); }
    ctx.stroke();
    /* the error: the space between where you are and where you meant to be */
    ctx.beginPath();
    for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * (W - 18); ctx.lineTo(x, Y(ref[(head + i) % N])); }
    for (let i = N - 1; i >= 0; i--) { const x = (i / (N - 1)) * (W - 18); ctx.lineTo(x, Y(act[(head + i) % N])); }
    ctx.closePath();
    ctx.fillStyle = mode === 'ok' ? 'rgba(200,147,90,0.06)' : 'rgba(192,57,43,0.13)';
    ctx.fill();
    trace(ref, 'rgba(234,228,216,0.5)', 1, [5, 6]);
    if (mode === 'a') trace(per, 'rgba(224,90,64,0.9)', 1.25);
    if (mode === 'b') trace(dbt, 'rgba(214,84,60,0.8)', 1.25, [2, 5]);
    trace(act, '#daa76a', 2, null, 10);
    const last = (head + N - 1) % N, hx = W - 18;
    [[ref, 'rgba(234,228,216,0.8)', 2.5], [act, '#f5d9ae', 4]].forEach(([buf, color, r]) => {
      ctx.beginPath(); ctx.arc(hx, Y(buf[last]), r, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 14; ctx.fill(); ctx.shadowBlur = 0;
    });
  }
  function meters() {
    ui.eff.style.transform = `scaleX(${st.eff.toFixed(3)})`;
    ui.err.style.transform = `scaleX(${st.err.toFixed(3)})`;
  }
  function setMode(m) {
    if (m === mode) return;
    mode = m;
    host.dataset.mode = m;
    btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    rows.forEach((r) => r.classList.toggle('is-live', r.dataset.mode === m));
    ui.ret.textContent = RETURNS[m];
    ui.third.textContent = THIRD[m];
    if (REDUCED) { for (let i = 0; i < N * 2; i++) { step(); if (i % 2) push(); } draw(); meters(); }
  }
  btns.forEach((b) => b.addEventListener('click', () => { pinned = b.dataset.mode; setMode(pinned); }));
  rows.forEach((r) => {
    const m = r.dataset.mode;
    r.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') setMode(m); });
    r.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') setMode(pinned); });
    const toggle = () => { pinned = pinned === m ? 'ok' : m; setMode(pinned); };
    r.addEventListener('click', toggle);
    r.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  });

  let visible = false, acc = 0, lastT = 0, frame = 0;
  size();
  window.addEventListener('resize', () => { size(); draw(); });
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) { size(); lastT = 0; } }).observe(host);
  draw(); meters();
  if (REDUCED) return;
  (function loop(now) {
    requestAnimationFrame(loop);
    if (!visible || document.hidden) { lastT = 0; return; }
    if (!lastT) lastT = now;
    acc += Math.min((now - lastT) / 1000, 0.1); lastT = now;
    while (acc >= STEP) { step(); acc -= STEP; if (frame++ % 2) push(); }
    draw();
    if (frame % 3 === 0) meters();
  })(performance.now());
}

/* ── 5. PATTERN LOCATORS ───────────────────────────────────── */
function patterns(api) {
  const chip = $('#break-chip'), chipText = $('#breakText'), stage = $('#arch-stage');
  const clear = () => { if (api) api.breakLoops([]); if (chip) chip.hidden = true; $$('.pattern-row.is-located').forEach((r) => r.classList.remove('is-located')); };
  if (chip) chip.addEventListener('click', clear);

  $$('.pattern-row').forEach((row) => {
    const loops = (row.dataset.loops || '').split(',').map(Number).filter(Boolean);
    const R = [0, 11, 21, 31];
    let svg = '<svg viewBox="-36 -36 72 72" aria-hidden="true">';
    for (let k = 1; k <= 3; k++) {
      const brk = loops.includes(k);
      const circ = 2 * Math.PI * R[k];
      svg += brk
        ? `<circle class="pm-ring brk" r="${R[k]}" stroke-dasharray="${(circ * 0.8).toFixed(1)} ${(circ * 0.2).toFixed(1)}" style="--d:${k * 0.37}s"/>`
        : `<circle class="pm-ring" r="${R[k]}"/><g class="pm-orb" style="--t:${[0, 3.5, 8, 17][k]}s"><circle cx="${R[k]}" r="2.1"/></g>`;
    }
    svg += '<circle class="pm-core" r="2.6"/></svg>';
    const mini = document.createElement('div');
    mini.className = 'pr-mini';
    mini.innerHTML = svg;
    row.prepend(mini);

    const btn = $('.pr-locate', row);
    if (!btn) return;
    if (!api) { btn.hidden = true; return; }
    btn.addEventListener('click', () => {
      const already = row.classList.contains('is-located');
      clear();
      if (already) return;
      row.classList.add('is-located');
      api.breakLoops(loops);
      chipText.textContent = `${row.dataset.pattern} · Loop ${loops.map((k) => ROMAN[k]).join(' + ')} broken`;
      chip.hidden = false;
      stage.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'center' });
    });
  });

  /* arriving from a Break Point result: /architecture?pattern=runner|fixer|fader|fighter */
  const want = (new URLSearchParams(location.search).get('pattern') || '').toLowerCase();
  const row = want && $$('.pattern-row').find((r) => (r.dataset.pattern || '').toLowerCase().endsWith(want));
  const go = row && $('.pr-locate', row);
  if (go && api) setTimeout(() => go.click(), 900);
}

/* ── 6. MOBILE: swipe the node cards, the field follows ────── */
function carousel(api) {
  const wrap = $('#arcNodes');
  if (!wrap || !api) return;
  const cards = $$('.arc-node-card', wrap);
  let raf = 0, cur = null;
  const pick = () => {
    raf = 0;
    if (!isMobile()) { if (cur) { cur.classList.remove('on'); cur = null; api.focus(null); } return; }
    const r = wrap.getBoundingClientRect(), mid = r.left + r.width / 2;
    let best = null, bd = 1e9;
    cards.forEach((c) => {
      const cr = c.getBoundingClientRect(), d = Math.abs(cr.left + cr.width / 2 - mid);
      if (d < bd) { bd = d; best = c; }
    });
    if (best && best !== cur) {
      if (cur) cur.classList.remove('on');
      cur = best; best.classList.add('on');
      api.focus(best.dataset.id);
    }
  };
  wrap.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(pick); }, { passive: true });
  window.addEventListener('resize', pick);
  api.onFocus = (id) => {
    if (!isMobile()) return;
    const card = cards.find((c) => c.dataset.id === id);
    if (card) wrap.scrollTo({ left: card.offsetLeft - (wrap.clientWidth - card.offsetWidth) / 2, behavior: REDUCED ? 'auto' : 'smooth' });
  };
  pick();
}

/* ── 7. CHROME — progress, section rail, decode, magnets ───── */
function chrome() {
  const secs = ['s-diagnosis', 's-architecture', 's-patterns', 's-comparator', 's-cta'].map((id) => {
    const el = document.getElementById(id), lab = el && $('.s-label', el);
    return el && { el, name: lab ? lab.textContent.replace(/^\/\/\s*/, '') : id };
  }).filter(Boolean);
  const bar = document.createElement('div');
  bar.className = 'hud-progress';
  bar.innerHTML = '<i></i>';
  const rail = document.createElement('nav');
  rail.className = 'hud-rail';
  rail.setAttribute('aria-label', 'On this page');
  rail.innerHTML = secs.map((s) => `<a href="#${s.el.id}"><i></i><span>${s.name}</span></a>`).join('');
  document.body.append(bar, rail);
  const links = $$('a', rail), fill = bar.firstChild;
  let queued = false;
  const update = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    fill.style.transform = `scaleX(${max > 0 ? clamp(window.scrollY / max, 0, 1) : 0})`;
    let on = 0;
    secs.forEach((s, i) => { if (s.el.getBoundingClientRect().top < window.innerHeight * 0.5) on = i; });
    links.forEach((a, i) => a.classList.toggle('on', i === on));
  };
  window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
  update();

  /* mono labels resolve out of noise as they arrive */
  if (!REDUCED) {
    const GLYPHS = '/\\<>_-=+*#01';
    const run = (el) => {
      const txt = el.textContent, start = performance.now(), D = 520 + txt.length * 14;
      (function step() {
        const p = Math.min(1, (performance.now() - start) / D), n = Math.floor(p * txt.length);
        let out = txt.slice(0, n);
        for (let i = n; i < txt.length; i++) out += txt[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        el.textContent = out;
        if (p < 1) requestAnimationFrame(step); else el.textContent = txt;
      })();
    };
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      run(e.target);
    }), { threshold: 0.6 });
    $$('.s-label, .diag-col-label, .loop-card-num, .pr-col-label').forEach((el) => io.observe(el));
  }

  if (FINE && !REDUCED) {
    $$('.btn-primary-new').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(((e.clientX - r.left) / r.width - 0.5) * 12).toFixed(1)}px,${(((e.clientY - r.top) / r.height - 0.5) * 8 - 2).toFixed(1)}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }
  tilt('.diag-col, .loop-card, .failure-row', { max: 3.5, lift: 6 });
}

/* ── boot ──────────────────────────────────────────────────── */
chrome();
scope();
const world = createWorld({ dust: 820 });
let api = null;
if (world) {
  emblem(world);
  api = field(world);
  halo(world);
}
else if (window.VARCH && window.VARCH.fallback) window.VARCH.fallback();
patterns(api);
carousel(api);
root.classList.add('arch-ready');
