/* ═══════════════════════════════════════════════════════════════
   /systems — the library as a galaxy. One star per system, one
   cluster per category, laid along two spiral arms. Reads the page's
   global DATA; the list below stays the source of truth.
   ═══════════════════════════════════════════════════════════════ */
import {
  THREE, COLORS, REDUCED, createWorld, makeStars,
  clamp, lerp, damp, easeOutExpo, rand,
} from './vincere-3d.js';

const DATA = window.DATA;
const hero = document.getElementById('galaxyHero');
const stage = document.getElementById('galaxyStage');
const anchorEl = document.getElementById('galaxyAnchor');
const tip = document.getElementById('starTip');
const search = document.getElementById('searchInput');

const world = createWorld({ dust: 520 });
if (world && DATA && stage) init();

function gauss(seed) {
  // cheap, deterministic, roughly normal
  return (rand(seed) + rand(seed + 17.3) + rand(seed + 41.9) - 1.5) * 1.15;
}

function init() {
  const R_MAX = 540;
  const TURNS = 2.3 * Math.PI;
  const armAngle = (arm, f) => arm * Math.PI + TURNS * f;

  /* ── stars: one per system ───────────────────────────────── */
  const ramp = ['#f1e9da', '#daa76a', '#c8935a', '#b87333', '#c47a5a', '#8fb0d3'].map((h) => new THREE.Color(h));
  const rampAt = (t) => {
    const x = clamp(t, 0, 0.9999) * (ramp.length - 1);
    const i = Math.floor(x);
    return ramp[i].clone().lerp(ramp[i + 1], x - i);
  };
  const stars = [];
  const clusters = DATA.map((cat, ci) => {
    const arm = ci % 2;
    const f = (Math.floor(ci / 2) + 0.5 + arm * 0.5) / 16.5;
    const r = 78 + 440 * Math.pow(f, 0.86);
    const th = armAngle(arm, f);
    const center = new THREE.Vector3(Math.cos(th) * r, 0, Math.sin(th) * r);
    const n = cat.systems.length;
    const cr = 4.6 * Math.sqrt(n);
    const color = rampAt(((ci * 11) % DATA.length) / (DATA.length - 1));
    cat.systems.forEach((sys, j) => {
      const rr = cr * Math.sqrt((j + 0.5) / n);
      const a = j * 2.39996 + ci;
      const gi = stars.length;
      stars.push({
        i: gi, ci, sys,
        base: new THREE.Vector3(
          center.x + Math.cos(a) * rr,
          gauss(gi * 1.37) * cr * 0.3,
          center.z + Math.sin(a) * rr,
        ),
        color: color.clone().lerp(COLORS.white, rand(gi * 2.2) * 0.35),
        tw: 0.6 + rand(gi * 3.3) * 1.8, ph: rand(gi * 4.4) * 6.28,
        k: 1, match: true,
        hay: (sys[0] + '|' + sys[1] + '|' + sys[2] + '|' + sys[3] + '|' + (sys[4] || '') + '|' + (sys[5] || []).join(' ') + '|' + (sys[6] || '') + '|' + (sys[7] || []).join(' ')).toLowerCase(),
      });
    });
    return { center, cr, n };
  });
  const N = stars.length;
  const cloud = makeStars(N, { maxPx: 140 });
  stars.forEach((s) => cloud.setColor(s.i, s.color));
  cloud.touch('color');

  /* ── the galaxy itself: arm dust + bulge ─────────────────── */
  const DUST = window.innerWidth < 700 ? 2200 : 5200;
  const dust = makeStars(DUST, { maxPx: 60 });
  const dustBase = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    let x, y, z, c, a, s;
    if (i < DUST * 0.16) {            // bulge
      const r = Math.abs(gauss(i * 1.1)) * 60;
      const th = rand(i * 7.7) * 6.283;
      x = Math.cos(th) * r; z = Math.sin(th) * r; y = gauss(i * 2.9) * 16;
      c = COLORS.glow.clone().lerp(COLORS.white, rand(i * 3.1) * 0.6);
      a = 0.2 + rand(i * 5.3) * 0.4; s = 5 + rand(i * 6.1) * 8;
    } else {                          // arms
      const arm = i % 2;
      const f = Math.pow(rand(i * 1.9), 0.75);
      const r = 50 + (R_MAX + 30) * f + gauss(i * 2.2) * 26;
      const th = armAngle(arm, clamp((r - 78) / 440, 0, 1.2) ** (1 / 0.86)) + gauss(i * 4.1) * (0.3 - f * 0.14);
      x = Math.cos(th) * r; z = Math.sin(th) * r; y = gauss(i * 8.3) * (13 - f * 6);
      c = COLORS.cream.clone().lerp(COLORS.ember, clamp(f + gauss(i) * 0.2, 0, 1));
      if (rand(i * 9.9) > 0.9) c.lerp(COLORS.steel, 0.7);
      a = (0.16 + rand(i * 5.3) * 0.42) * (1 - f * 0.45); s = 4 + rand(i * 6.1) * 6;
    }
    dustBase[i * 3] = x; dustBase[i * 3 + 1] = y; dustBase[i * 3 + 2] = z;
    dust.setColor(i, c); dust.alpha[i] = a; dust.size[i] = s;
  }
  dust.touch('color', 'alpha', 'size');
  const dustAlpha = dust.alpha.slice();

  const coreGlow = makeStars(2, { maxPx: 900 });
  coreGlow.setColor(0, COLORS.glow); coreGlow.size[0] = 520; coreGlow.alpha[0] = 0.3;
  coreGlow.setColor(1, COLORS.white); coreGlow.size[1] = 150; coreGlow.alpha[1] = 0.4;
  coreGlow.touch('color', 'size', 'alpha');

  /* hovered star gets a ring */
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1, 48),
    new THREE.MeshBasicMaterial({ color: COLORS.white, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );

  const root = new THREE.Group();
  const tiltG = new THREE.Group();
  const spin = new THREE.Group();
  root.add(tiltG); tiltG.add(spin);
  spin.add(coreGlow.points, dust.points, cloud.points);
  root.add(ring);

  let S = 1, narrow = false;
  const anchor = world.anchor(anchorEl, root, (r, u) => {
    narrow = r.width < 700;
    // on phones the disc is allowed to run off both edges — it reads bigger and more immersive
    const px = narrow ? Math.max(r.width * 0.62, 300) : Math.min(r.width * 0.47, 700);
    S = (px / R_MAX) * u;
    root.scale.setScalar(S);
  });

  /* ── interaction ─────────────────────────────────────────── */
  let hover = -1, auto = -1, autoAt = 0, pointerIn = false, query = '';
  let mx = 0, my = 0, t0 = -1;
  const scr = new Float32Array(N * 2);
  const v = new THREE.Vector3(), o = { x: 0, y: 0 };

  stage.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') { pointerIn = true; mx = e.clientX; my = e.clientY; } });
  stage.addEventListener('pointerleave', () => { pointerIn = false; });
  const openEntry = (i) => {
    const rows = document.querySelectorAll('.system-row');
    const row = rows[i];
    if (!row || row.style.display === 'none') return;
    row.classList.add('active');
    row.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'center' });
    const def = row.querySelector('.def-panel');
    if (def && !def.classList.contains('open') && window.toggleDef) window.toggleDef(row);
    row.classList.add('row-flash');
    setTimeout(() => row.classList.remove('row-flash'), 2600);
  };
  stage.addEventListener('click', (e) => {
    mx = e.clientX; my = e.clientY;
    const hit = pick(22);
    if (hit < 0) return;
    if (e.pointerType === 'touch' || !pointerIn) { auto = hit; autoAt = world.time + 6; tip.classList.add('tappable'); return; }
    openEntry(hit);
  });
  tip.addEventListener('click', () => { const i = hover >= 0 ? hover : auto; if (i >= 0) openEntry(i); });

  function project() {
    spin.updateWorldMatrix(true, false);
    const m = spin.matrixWorld;
    for (let i = 0; i < N; i++) {
      v.set(cloud.pos[i * 3], cloud.pos[i * 3 + 1], cloud.pos[i * 3 + 2]).applyMatrix4(m);
      world.toScreen(v, o);
      scr[i * 2] = o.x; scr[i * 2 + 1] = o.y;
    }
  }
  function pick(radius) {
    project();
    let best = -1, bd = radius;
    for (let i = 0; i < N; i++) {
      if (!stars[i].match) continue;
      const d = Math.hypot(scr[i * 2] - mx, scr[i * 2 + 1] - my);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  if (search) {
    search.addEventListener('input', () => {
      query = search.value.toLowerCase().trim();
      stars.forEach((s) => { s.match = !query || s.hay.indexOf(query) !== -1; });
      auto = -1; autoAt = 0;
    });
  }

  let shown = -1;
  function showTip(i) {
    if (i === shown) return;
    shown = i;
    if (i < 0) { tip.classList.remove('on'); return; }
    const s = stars[i];
    tip.innerHTML = `<span class="star-tip-name">${s.sys[0]}</span><span class="star-tip-meta">${DATA[s.ci].category}${s.sys[4] ? ' &middot; ' + s.sys[4] : ''}</span><span class="star-tip-go">Open entry &rarr;</span>`;
    tip.classList.add('on');
  }

  /* ── frame ───────────────────────────────────────────────── */
  let spinA = 0, introDone = false;
  world.onFrame((t, dt) => {
    if (!anchor.on) { if (shown >= 0) showTip(-1); return; }
    if (t0 < 0) t0 = t;
    const it = REDUCED ? 99 : t - t0;

    if (!REDUCED) spinA += dt * (hover >= 0 ? 0.004 : 0.022);
    spin.rotation.y = -spinA;
    tiltG.rotation.set((narrow ? 0.72 : 0.46) + world.pointer.y * 0.045, 0, -0.13 + world.pointer.x * 0.03);

    /* intro: the disc unwinds from the core */
    if (!introDone) {
      const e = easeOutExpo(clamp(it / 3.2, 0, 1));
      const sw = (1 - e) * 2.6, cs = Math.cos(sw), sn = Math.sin(sw);
      for (const s of stars) {
        const k = easeOutExpo(clamp((it - 0.15 - (s.ci / DATA.length) * 0.9) / 2.4, 0, 1));
        const x = s.base.x * k, z = s.base.z * k;
        cloud.pos[s.i * 3] = x * cs - z * sn;
        cloud.pos[s.i * 3 + 1] = s.base.y * k;
        cloud.pos[s.i * 3 + 2] = x * sn + z * cs;
      }
      for (let i = 0; i < DUST; i++) {
        const x = dustBase[i * 3] * e, z = dustBase[i * 3 + 2] * e;
        dust.pos[i * 3] = x * cs - z * sn;
        dust.pos[i * 3 + 1] = dustBase[i * 3 + 1] * e;
        dust.pos[i * 3 + 2] = x * sn + z * cs;
      }
      cloud.touch('pos'); dust.touch('pos');
      if (it > 3.4) introDone = true;
    }

    /* hover / guided tour */
    if (pointerIn) {
      hover = pick(18);
      const c = document.querySelector('.custom-cursor');
      if (c) c.classList.toggle('hovering', hover >= 0);
    } else {
      hover = -1;
      if (!REDUCED && introDone && t > autoAt) {
        // idle: name a system every few seconds so the field explains itself
        const pool = stars.filter((s) => s.match);
        auto = pool.length ? pool[Math.floor(Math.random() * pool.length)].i : -1;
        autoAt = t + 3.4;
        tip.classList.remove('tappable');
      }
    }
    const focus = hover >= 0 ? hover : (pointerIn ? -1 : auto);
    const fc = focus >= 0 ? stars[focus].ci : -1;

    /* star look */
    const kk = damp(7, dt);
    const dimAll = query ? 0.045 : 1;
    for (const s of stars) {
      let target = s.match ? (query ? 1.5 : 1) : dimAll;
      if (hover >= 0 && s.match) target *= s.ci === fc ? 1.5 : 0.5;
      else if (focus >= 0 && s.ci === fc && s.match) target *= 1.25;
      s.k += (target - s.k) * kk;
      const twk = REDUCED ? 1 : 0.78 + 0.22 * Math.sin(t * s.tw + s.ph);
      const isF = s.i === focus;
      cloud.alpha[s.i] = clamp(0.9 * s.k * twk, 0, 1);
      cloud.size[s.i] = (isF ? 52 : 19) * (0.75 + 0.3 * Math.min(s.k, 1.6));
    }
    cloud.touch('alpha', 'size');
    const dk = query ? 0.3 : 1;
    dust.material.uniforms.uOpacity.value += (dk - dust.material.uniforms.uOpacity.value) * kk;
    coreGlow.material.uniforms.uOpacity.value = dust.material.uniforms.uOpacity.value * clamp(it / 2, 0, 1);
    cloud.material.uniforms.uGroupScale.value = S;
    dust.material.uniforms.uGroupScale.value = S;
    coreGlow.material.uniforms.uGroupScale.value = S;

    /* tooltip + ring follow the focused star */
    if (focus >= 0) {
      spin.updateWorldMatrix(true, false);
      v.set(cloud.pos[focus * 3], cloud.pos[focus * 3 + 1], cloud.pos[focus * 3 + 2]).applyMatrix4(spin.matrixWorld);
      ring.position.copy(v).sub(root.position).divideScalar(S);
      ring.scale.setScalar(15 + (REDUCED ? 0 : Math.sin(t * 3) * 1.2));
      ring.material.opacity += (0.75 - ring.material.opacity) * kk;
      world.toScreen(v, o);
      const hr = hero.getBoundingClientRect();
      const x = clamp(o.x - hr.left, 120, hr.width - 120), y = o.y - hr.top;
      const inside = o.y > hr.top + 60 && o.y < hr.bottom - 10;
      tip.style.transform = `translate3d(${x.toFixed(1)}px,${(y - 22).toFixed(1)}px,0) translate(-50%,-100%)`;
      showTip(inside ? focus : -1);
    } else {
      ring.material.opacity += (0 - ring.material.opacity) * kk;
      showTip(-1);
    }
  });
}
