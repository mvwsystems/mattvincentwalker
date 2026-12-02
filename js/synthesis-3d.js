/* ═══════════════════════════════════════════════════════════════
   /the-synthesis — four threads braid across the hero and resolve
   into one voice. Each thread is one of the show's four themes;
   hovering a theme card lights its thread.
   ═══════════════════════════════════════════════════════════════ */
import {
  THREE, COLORS, REDUCED, createWorld, makeStars, lineMaterial, tilt,
  clamp, lerp, damp, easeOutExpo,
} from './vincere-3d.js';

tilt('.episode-card, .host-visual', { max: 5, lift: 8 });
tilt('.theme-card', { max: 4, lift: 6 });

const world = createWorld({ dust: 800 });
const el = document.getElementById('synthWave');
if (world && el) init();

function init() {
  // order matches the theme cards: AI, Identity, Faith, Performance
  const THREADS = ['#8fb0d3', '#c8935a', '#f1e9da', '#c47a5a'].map((h) => new THREE.Color(h));
  const N = THREADS.length, M = 250;
  // in units of the slot's width. Desktop: threads cross the whole hero and meet at the
  // slot's left edge. Phone (one column): they meet mid-slot so the braid stays on screen.
  let X0 = -2.35, XC = -0.42;
  const X1 = 0.5;
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);

  const at = (k, s, t, out) => {
    const E = Math.pow(1 - s, 1.35);
    const base = ((k - 1.5) / 1.5) * 0.36;
    out.set(
      lerp(X0, XC, s),
      E * (base + 0.14 * Math.sin(s * 7 + t * 0.55 + k * 1.7) + 0.06 * Math.sin(s * 17 - t * 0.8 + k)),
      E * 0.34 * Math.cos(s * 5.5 + t * 0.45 + k * 1.57),
    );
    return out;
  };

  const strands = THREADS.map((color, k) => {
    const dots = makeStars(M, { maxPx: 60 });
    for (let i = 0; i < M; i++) dots.setColor(i, color);
    dots.touch('color');
    const pos = new Float32Array(M * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const col = new Float32Array(M * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const line = new THREE.Line(geo, lineMaterial({ vertexColors: true }));
    line.frustumCulled = false;
    const sparks = makeStars(3, { maxPx: 160 });
    for (let i = 0; i < 3; i++) sparks.setColor(i, color.clone().lerp(COLORS.white, 0.5));
    sparks.touch('color');
    body.add(line, dots.points, sparks.points);
    return { color, dots, line, pos, col, geo, sparks, k: 1 };
  });

  /* the single voice the threads become */
  const B = 60;
  const barPos = new Float32Array(B * 6), barCol = new Float32Array(B * 6);
  const barGeo = new THREE.BufferGeometry();
  barGeo.setAttribute('position', new THREE.BufferAttribute(barPos, 3));
  barGeo.setAttribute('color', new THREE.BufferAttribute(barCol, 3));
  const bars = new THREE.LineSegments(barGeo, lineMaterial({ vertexColors: true }));
  bars.frustumCulled = false;
  const tips = makeStars(B * 2, { maxPx: 40 });
  const node = makeStars(2, { maxPx: 500 });
  node.setColor(0, COLORS.amber); node.setColor(1, COLORS.white);
  node.pos[0] = node.pos[3] = XC;
  node.touch('color', 'pos');
  body.add(bars, tips.points, node.points);

  let S = 1, hot = -1, t0 = -1;
  const anchor = world.anchor(el, g, (r, u) => {
    S = r.width * u; g.scale.setScalar(S);
    const narrow = world.W < 769;
    X0 = narrow ? -0.72 : -2.35; XC = narrow ? 0.02 : -0.42;
    node.pos[0] = node.pos[3] = XC; node.touch('pos');
  });
  document.querySelectorAll('.theme-card').forEach((c, k) => {
    c.addEventListener('pointerenter', () => { hot = k; });
    c.addEventListener('pointerleave', () => { hot = -1; });
  });

  const v = new THREE.Vector3(), c = new THREE.Color();
  world.onFrame((t, dt) => {
    if (!anchor.on) return;
    if (t0 < 0) t0 = t;
    const it = REDUCED ? 99 : t - t0;
    const tt = REDUCED ? 3 : t;
    const draw = easeOutExpo(clamp((it - 0.3) / 2.6, 0, 1));   // threads draw in left → right
    body.rotation.set(world.pointer.y * 0.1, -0.2 + world.pointer.x * 0.16, 0);

    strands.forEach((st, k) => {
      const target = hot < 0 ? 1 : (hot === k ? 1.7 : 0.28);
      st.k += (target - st.k) * damp(6, dt);
      for (let i = 0; i < M; i++) {
        const s = i / (M - 1);
        at(k, s, tt, v);
        st.pos[i * 3] = st.dots.pos[i * 3] = v.x;
        st.pos[i * 3 + 1] = st.dots.pos[i * 3 + 1] = v.y;
        st.pos[i * 3 + 2] = st.dots.pos[i * 3 + 2] = v.z;
        const fade = clamp(s / 0.5, 0, 1);
        const a = (0.05 + 0.95 * fade * fade) * (s <= draw ? 1 : 0) * Math.min(st.k, 1.5);
        st.dots.alpha[i] = a * 0.75;
        st.dots.size[i] = 0.02 + 0.014 * fade;
        const b = a * 0.55;
        st.col[i * 3] = st.color.r * b; st.col[i * 3 + 1] = st.color.g * b; st.col[i * 3 + 2] = st.color.b * b;
      }
      st.geo.attributes.position.needsUpdate = true; st.geo.attributes.color.needsUpdate = true;
      st.dots.touch('pos', 'alpha', 'size');
      st.dots.material.uniforms.uGroupScale.value = S;
      for (let j = 0; j < 3; j++) {
        const s = REDUCED ? 0.3 + j * 0.25 : (t * 0.11 + j / 3 + k * 0.17) % 1;
        at(k, s, tt, v);
        st.sparks.pos[j * 3] = v.x; st.sparks.pos[j * 3 + 1] = v.y; st.sparks.pos[j * 3 + 2] = v.z;
        st.sparks.alpha[j] = Math.sin(s * Math.PI) * clamp(s * 2, 0, 1) * draw * Math.min(st.k, 1.4) * 0.9;
        st.sparks.size[j] = 0.085;
      }
      st.sparks.touch('pos', 'alpha', 'size');
      st.sparks.material.uniforms.uGroupScale.value = S;
    });

    /* voice */
    const voice = clamp((it - 2.2) / 1.2, 0, 1);
    for (let i = 0; i < B; i++) {
      const p = i / (B - 1);
      const x = lerp(XC + 0.035, X1, p);
      const n = Math.sin(p * 23 + tt * 4.6) * 0.5 + Math.sin(p * 61 - tt * 7.1) * 0.3 + Math.sin(p * 9 + tt * 2.1) * 0.4;
      const h = Math.pow(Math.sin(Math.PI * clamp(p * 0.96 + 0.02, 0, 1)), 0.7) * (0.018 + 0.1 * Math.abs(n)) * voice;
      const o = i * 6;
      barPos[o] = barPos[o + 3] = x; barPos[o + 1] = h; barPos[o + 4] = -h; barPos[o + 2] = barPos[o + 5] = 0;
      c.copy(COLORS.glow).lerp(COLORS.amber, p).multiplyScalar(0.55 + Math.abs(n) * 0.6);
      barCol[o] = barCol[o + 3] = c.r; barCol[o + 1] = barCol[o + 4] = c.g; barCol[o + 2] = barCol[o + 5] = c.b;
      for (let e = 0; e < 2; e++) {
        const q = i * 2 + e;
        tips.pos[q * 3] = x; tips.pos[q * 3 + 1] = e ? -h : h; tips.pos[q * 3 + 2] = 0;
        tips.setColor(q, c);
        tips.size[q] = 0.022; tips.alpha[q] = 0.8 * voice;
      }
    }
    barGeo.attributes.position.needsUpdate = true; barGeo.attributes.color.needsUpdate = true;
    tips.touch('pos', 'color', 'size', 'alpha');
    tips.material.uniforms.uGroupScale.value = S;

    const beat = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.4);
    node.size[0] = 0.5 + beat * 0.14; node.alpha[0] = 0.34 * draw;
    node.size[1] = 0.09; node.alpha[1] = 0.95 * draw;
    node.touch('size', 'alpha');
    node.material.uniforms.uGroupScale.value = S;
  });
}
