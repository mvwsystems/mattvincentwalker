/* ═══════════════════════════════════════════════════════════════
   /framework — Vincere OS in depth.
   CSS 3D: the exploded stack, the 15-point lattice, the shame
           descent, card tilt.   (no WebGL needed)
   WebGL:  the hero glyph and the three-loop gyroscope, anchored
           into the page-wide scene from vincere-3d.js.
   ═══════════════════════════════════════════════════════════════ */
import {
  THREE, COLORS, REDUCED, FINE, createWorld, makeStars, lineMaterial, tilt,
  clamp, damp, easeOutExpo, rand,
} from './vincere-3d.js';

const root = document.documentElement;
if (FINE && !REDUCED) root.classList.add('fx3d');

/* ── 1. THE STACK — six plates, exploded ───────────────────── */
(function stack() {
  const host = document.getElementById('stack3d');
  const rows = [...document.querySelectorAll('.stack-rows .stack-row')];
  if (!host || !rows.length) return;
  const iso = document.createElement('div');
  iso.className = 'stack-iso';
  iso.innerHTML = '<div class="stack-floor"></div><div class="stack-spine"></div>';
  // row 01 (root cause) is the foundation plate; the output sits on top
  const plates = rows.map((row, i) => {
    const p = document.createElement('div');
    p.className = 'plate';
    p.style.setProperty('--i', i);
    p.innerHTML = `<b>${row.querySelector('.row-num').textContent}</b><span>${row.querySelector('.row-label').textContent}</span>`;
    iso.appendChild(p);
    return p;
  });
  host.appendChild(iso);

  let active = -1, userAt = -1e9, timer = 0, auto = 0;
  const set = (k) => {
    active = k;
    plates.forEach((p, i) => {
      p.classList.toggle('on', i === k);
      p.style.setProperty('--lift', k < 0 ? '0px' : (i > k ? '30px' : i === k ? '12px' : '0px'));
    });
    rows.forEach((r, i) => r.classList.toggle('on', i === k));
  };
  const user = (k) => { userAt = performance.now(); set(k); };
  rows.forEach((r, i) => {
    r.addEventListener('pointerenter', () => user(i));
    r.addEventListener('click', () => user(i));
  });
  plates.forEach((p, i) => p.addEventListener('pointerenter', () => user(i)));
  host.addEventListener('pointerleave', () => { userAt = performance.now(); });

  const io = new IntersectionObserver((es) => {
    es.forEach((e) => {
      if (e.isIntersecting) {
        host.classList.add('assembled');
        setTimeout(() => host.classList.add('live'), 1700);
        if (!timer && !REDUCED) {
          // idle: walk the layers from root cause to output
          timer = setInterval(() => {
            if (performance.now() - userAt < 5000) return;
            set(auto % (rows.length + 1) === rows.length ? -1 : auto % (rows.length + 1));
            auto++;
          }, 1500);
        }
      } else if (timer) { clearInterval(timer); timer = 0; }
    });
  }, { threshold: 0.3 });
  io.observe(host);

  if (FINE && !REDUCED) {
    const wrap = host.closest('.stack-wrap') || host;
    wrap.addEventListener('pointermove', (e) => {
      const r = wrap.getBoundingClientRect();
      iso.style.setProperty('--rz', (((e.clientX - r.left) / r.width - 0.5) * -22).toFixed(2) + 'deg');
      iso.style.setProperty('--rx', (((e.clientY - r.top) / r.height - 0.5) * -8).toFixed(2) + 'deg');
    });
    wrap.addEventListener('pointerleave', () => { iso.style.setProperty('--rz', '0deg'); iso.style.setProperty('--rx', '0deg'); });
  }
})();

/* ── 2. THE LATTICE — three planes of five ─────────────────── */
(function lattice() {
  const wrap = document.getElementById('lattice');
  const grid = document.getElementById('pointsGrid');
  if (!wrap || !grid) return;
  [...grid.children].forEach((cell, i) => {
    cell.style.setProperty('--z', [70, 0, -70][Math.floor(i / 5)] + 'px');
    cell.addEventListener('pointerenter', () => { cell.style.transitionDelay = '0s'; });
  });
  if (!FINE || REDUCED) return;
  wrap.addEventListener('pointermove', (e) => {
    const r = wrap.getBoundingClientRect();
    grid.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 16).toFixed(2) + 'deg');
    grid.style.setProperty('--rx', ((0.5 - (e.clientY - r.top) / r.height) * 14).toFixed(2) + 'deg');
  });
  wrap.addEventListener('pointerleave', () => { grid.style.removeProperty('--ry'); grid.style.removeProperty('--rx'); });
})();

/* ── 3. cards catch the light ──────────────────────────────── */
tilt('.level-card, .pattern-card, .proto-card, .fw-stage, .problem-node');

/* ── 4. WEBGL ──────────────────────────────────────────────── */
const world = createWorld({ dust: 950 });
if (world) { glyph(); loops(); }

/** a wireframe solid drawn with real tubes, so it holds up at any pixel density */
function tubes(geometry, radius, color, opacity) {
  const g = new THREE.Group();
  const pos = new THREE.EdgesGeometry(geometry).attributes.position;
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pos.count; i += 2) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1);
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 5, 1, true), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    g.add(m);
  }
  g.userData.mat = mat;
  return g;
}

/* hero glyph — the nested diamond, as three nested octahedra */
function glyph() {
  const el = document.getElementById('heroGlyph');
  if (!el) return;
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const outer = tubes(new THREE.OctahedronGeometry(1), 0.0075, COLORS.dim, 0.95);
  const mid = tubes(new THREE.OctahedronGeometry(0.62), 0.007, COLORS.amber, 0.9);
  const inner = tubes(new THREE.OctahedronGeometry(0.3), 0.007, COLORS.glow, 1);
  const facets = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.3),
    new THREE.MeshBasicMaterial({ color: COLORS.amber, transparent: true, opacity: 0.1, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  inner.add(facets);
  body.add(outer, mid, inner);

  const glow = makeStars(2, { maxPx: 900 });
  glow.setColor(0, COLORS.amber); glow.size[0] = 3.4; glow.alpha[0] = 0.2;
  glow.setColor(1, COLORS.white); glow.size[1] = 0.55; glow.alpha[1] = 0.85;
  glow.touch('color', 'size', 'alpha');
  g.add(glow.points);

  /* two orbits of motes */
  const ORB = 70;
  const motes = makeStars(ORB, { maxPx: 40 });
  const orbit = [];
  for (let i = 0; i < ORB; i++) {
    const ring = i % 2;
    orbit.push({ a: rand(i * 3.7) * 6.283, r: (ring ? 1.75 : 1.4) + (rand(i * 1.3) - 0.5) * 0.12, sp: (ring ? -0.16 : 0.24) * (0.8 + rand(i) * 0.4), ring, y: (rand(i * 9.1) - 0.5) * 0.06 });
    motes.setColor(i, COLORS.cream.clone().lerp(COLORS.amber, rand(i * 5.5)));
    motes.size[i] = 0.05 + rand(i * 2.1) * 0.09;
  }
  motes.touch('color', 'size');
  const orbA = new THREE.Group(), orbB = new THREE.Group();
  orbA.rotation.set(1.25, 0, 0.35); orbB.rotation.set(1.05, 0, -0.5);
  g.add(orbA, orbB);
  // one Points object can only sit in one group, so the second orbit is transformed by hand
  orbA.add(motes.points);
  const mB = new THREE.Matrix4();
  const v = new THREE.Vector3();

  let S = 1, t0 = -1;
  const anchor = world.anchor(el, g, (r, u) => { S = r.width * u * 0.46; g.scale.setScalar(S); });

  world.onFrame((t) => {
    if (!anchor.on) return;
    if (t0 < 0) t0 = t;
    const it = REDUCED ? 99 : t - t0;
    const e = easeOutExpo(clamp((it - 0.2) / 2.2, 0, 1));
    const tt = REDUCED ? 0.6 : t;
    body.scale.setScalar(0.35 + 0.65 * e);
    body.rotation.set(0.42 + world.pointer.y * 0.35, (1 - e) * -3 + world.pointer.x * 0.5, 0);
    outer.rotation.y = tt * 0.22;
    mid.rotation.y = -tt * 0.36; mid.rotation.x = tt * 0.13;
    inner.rotation.y = tt * 0.7; inner.rotation.z = tt * 0.31;
    outer.userData.mat.opacity = 0.95 * e;
    mid.userData.mat.opacity = 0.9 * e;
    inner.userData.mat.opacity = e;
    glow.alpha[0] = (0.2 + (REDUCED ? 0 : Math.sin(t * 1.1) * 0.04)) * e;
    glow.alpha[1] = 0.85 * e;
    glow.touch('alpha');
    glow.material.uniforms.uGroupScale.value = S;

    orbB.updateMatrix(); orbA.updateMatrix();
    mB.copy(orbA.matrix).invert().multiply(orbB.matrix);
    for (let i = 0; i < ORB; i++) {
      const o = orbit[i];
      const a = o.a + tt * o.sp;
      v.set(Math.cos(a) * o.r, o.y, Math.sin(a) * o.r);
      if (o.ring) v.applyMatrix4(mB);
      motes.pos[i * 3] = v.x; motes.pos[i * 3 + 1] = v.y; motes.pos[i * 3 + 2] = v.z;
      motes.alpha[i] = (0.35 + 0.45 * rand(i * 6.6)) * clamp((it - 1) / 1.5, 0, 1);
    }
    motes.touch('pos', 'alpha');
    motes.material.uniforms.uGroupScale.value = S;
  });
}

/* three-loop hierarchy — a gimbal. Inner loop spins fast, outer loop slow. */
function loops() {
  const el = document.getElementById('loopsStage');
  if (!el) return;
  const cards = [...document.querySelectorAll('.loop-card[data-loop]')];
  const g = new THREE.Group();
  const base = new THREE.Group();
  g.add(base);

  // index 0 = Loop 1 (state, seconds) … index 2 = Loop 3 (consequence, years)
  const SPEC = [
    { r: 0.36, color: COLORS.amber, k: 1, orbit: 2.3, spin: 0.55 },
    { r: 0.66, color: new THREE.Color('#b3a892'), k: 0.62, orbit: 0.8, spin: 0.2 },
    { r: 1.0, color: new THREE.Color('#857b6c'), k: 0.5, orbit: 0.27, spin: 0.06 },
  ];
  const TRAIL = 22;
  const rings = SPEC.map((s) => {
    const grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: s.color.clone(), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    const torus = new THREE.Mesh(new THREE.TorusGeometry(s.r, 0.0052, 6, 200), mat);
    // ticks around the ring, like an instrument dial
    const tp = [];
    const n = Math.round(s.r * 72);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r0 = s.r * (i % 6 === 0 ? 0.94 : 0.972);
      tp.push(Math.cos(a) * r0, Math.sin(a) * r0, 0, Math.cos(a) * s.r, Math.sin(a) * s.r, 0);
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
    const ticks = new THREE.LineSegments(tg, lineMaterial({ color: s.color, opacity: 0.35 }));
    const dot = makeStars(TRAIL, { maxPx: 200 });
    for (let i = 0; i < TRAIL; i++) dot.setColor(i, s.color.clone().lerp(COLORS.white, i === 0 ? 0.7 : 0.15));
    dot.touch('color');
    grp.add(torus, ticks, dot.points);
    return { ...s, grp, mat, ticks, dot, flash: 0, hot: 0, angle: rand(s.r * 9) * 6 };
  });
  // nest them: 3 ⊃ 2 ⊃ 1
  base.add(rings[2].grp); rings[2].grp.add(rings[1].grp); rings[1].grp.add(rings[0].grp);

  const core = makeStars(2, { maxPx: 600 });
  core.setColor(0, COLORS.amber); core.setColor(1, COLORS.white);
  core.touch('color');
  rings[0].grp.add(core.points);

  const spark = makeStars(1, { maxPx: 300 });
  spark.setColor(0, COLORS.white); spark.touch('color');
  base.add(spark.points);

  let S = 1, hl = -1;
  const anchor = world.anchor(el, g, (r, u) => { S = Math.min(r.width, r.height) * u * 0.45; g.scale.setScalar(S); });
  cards.forEach((c) => {
    const k = parseInt(c.dataset.loop, 10) - 1;
    c.addEventListener('pointerenter', () => { hl = k; });
    c.addEventListener('pointerleave', () => { hl = -1; });
  });

  const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const inv = new THREE.Matrix4();
  const CYCLE = 7.5, HOP = 0.75;
  let last = -1;

  world.onFrame((t, dt) => {
    if (!anchor.on) return;
    const tt = REDUCED ? 2.2 : t;
    base.rotation.set(-1.02 + world.pointer.y * 0.16, 0.35 + world.pointer.x * 0.3, 0.12);
    rings[2].grp.rotation.z = tt * rings[2].spin;
    rings[1].grp.rotation.x = 0.55 + Math.sin(tt * rings[1].spin) * 0.5;
    rings[1].grp.rotation.z = tt * 0.11;
    rings[0].grp.rotation.y = tt * rings[0].spin;
    rings[0].grp.rotation.x = 0.7;

    /* cascade: Loop 3 → Loop 2 → Loop 1 → state */
    const ct = REDUCED ? 99 : t % CYCLE;
    const hop = Math.floor(ct / HOP);
    if (hop !== last) {
      last = hop;
      if (hop === 0) rings[2].flash = 1;
      if (hop === 1) rings[1].flash = 1;
      if (hop === 2) rings[0].flash = 1;
      cards.forEach((c) => c.classList.toggle('pulse', 3 - parseInt(c.dataset.loop, 10) === hop));
    }

    rings.forEach((r, k) => {
      r.flash *= Math.exp(-dt * 2.2);
      r.hot += ((hl === k ? 1 : 0) - r.hot) * damp(8, dt);
      const dimmed = hl >= 0 && hl !== k ? 0.45 : 1;
      const b = (r.k + r.flash * 1.3 + r.hot * 0.9) * dimmed;
      r.mat.color.copy(r.color).lerp(COLORS.white, clamp(r.flash * 0.5 + r.hot * 0.25, 0, 0.7)).multiplyScalar(Math.min(b, 2.2));
      r.ticks.material.opacity = clamp(0.3 * b, 0, 1);
      r.angle = tt * r.orbit + k * 2.1;
      for (let i = 0; i < TRAIL; i++) {
        const a = r.angle - i * (0.05 + 0.02 * k) * (REDUCED ? 0 : 1);
        r.dot.pos[i * 3] = Math.cos(a) * r.r; r.dot.pos[i * 3 + 1] = Math.sin(a) * r.r; r.dot.pos[i * 3 + 2] = 0;
        const f = 1 - i / TRAIL;
        r.dot.size[i] = (i === 0 ? 0.2 : 0.085 * f + 0.02);
        r.dot.alpha[i] = (i === 0 ? 1 : 0.5 * f * f) * dimmed * (REDUCED && i > 0 ? 0 : 1);
      }
      r.dot.touch('pos', 'size', 'alpha');
      r.dot.material.uniforms.uGroupScale.value = S;
    });

    const beat = rings[0].flash;
    core.size[0] = 0.5 + beat * 0.5; core.alpha[0] = 0.3 + beat * 0.5;
    core.size[1] = 0.1 + beat * 0.08; core.alpha[1] = 0.9;
    core.touch('size', 'alpha');
    core.material.uniforms.uGroupScale.value = S;

    /* the spark that carries the update inward, dot to dot */
    base.updateWorldMatrix(true, true);
    inv.copy(base.matrixWorld).invert();
    rings.forEach((r, k) => {
      P[k].set(Math.cos(r.angle) * r.r, Math.sin(r.angle) * r.r, 0).applyMatrix4(r.grp.matrixWorld).applyMatrix4(inv);
    });
    P[3].set(0, 0, 0);
    const path = [P[2], P[1], P[0], P[3]];
    const seg = ct / HOP;
    if (seg < 3) {
      const i = Math.floor(seg), f = seg - i;
      const e = f * f * (3 - 2 * f);
      const p = path[i].clone().lerp(path[i + 1], e);
      spark.pos[0] = p.x; spark.pos[1] = p.y; spark.pos[2] = p.z;
      spark.alpha[0] = 0.95; spark.size[0] = 0.16 + Math.sin(f * Math.PI) * 0.1;
    } else spark.alpha[0] = 0;
    spark.touch('pos', 'alpha', 'size');
    spark.material.uniforms.uGroupScale.value = S;
  });
}
