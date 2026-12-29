/* ═══════════════════════════════════════════════════════════════
   SITE 3D — the depth layer for every page that doesn't have its
   own scene (/map, /systems, /framework, /the-synthesis do).

   One script tag per page; everything is found by selector, so the
   pages themselves stay plain HTML:
     · dust that moves in perspective as you scroll      (all pages)
     · an emblem anchored into the hero                  (by page type)
         glyph  — the Vincere mark, beside .page-header titles
         halo   — instrument rings behind centred heroes
         align  — three rings that fall into alignment   (homepage)
     · cards that tilt, rows that fold up into place
   ═══════════════════════════════════════════════════════════════ */
import {
  THREE, COLORS, REDUCED, FINE, createWorld, makeStars, lineMaterial, tilt,
  clamp, lerp, damp, easeOutExpo, rand,
} from './vincere-3d.js';

const path = location.pathname;
const quiet = /privacy|terms|\/posts\/|post-template|finish-strong|the-hour|break-point\/(full|results|book)/.test(path);

/* ── styles ────────────────────────────────────────────────── */
const css = document.createElement('style');
css.textContent = `
.v3d-slot{position:absolute;pointer-events:none}
.v3d-glyph-slot{right:48px;top:118px;width:150px;height:150px}
@media(max-width:900px){.v3d-glyph-slot{right:16px;top:96px;width:92px;height:92px;opacity:.75}}
.v3d-align-slot{position:relative;width:100%;max-width:360px;aspect-ratio:1;margin:44px 0 0 -12px}
.v3d-align-slot span{position:absolute;left:0;right:0;bottom:-4px;text-align:center;font-family:var(--font-mono);font-size:9px;letter-spacing:3px;text-transform:uppercase;color:var(--amber-dim);opacity:0;transition:opacity 1.2s}
.v3d-align-slot.aligned span{opacity:1}
@media(max-width:900px){.v3d-align-slot{max-width:250px;margin:28px auto 0}}
.gl .turn{background:transparent}

/* rows fold up out of the page as they arrive */
.gl .numbered-row.reveal,.gl .work-row.reveal,.gl .de-row.reveal,.gl .mirror-line.reveal,.gl .process-step.reveal,.gl .soc-step.reveal{
  transform:perspective(1100px) rotateX(-15deg) translateY(28px);transform-origin:50% 0}
.gl .numbered-row.reveal.visible,.gl .work-row.reveal.visible,.gl .de-row.reveal.visible,.gl .mirror-line.reveal.visible,.gl .process-step.reveal.visible,.gl .soc-step.reveal.visible{transform:none}

/* the shield and small portraits turn slightly in space */
@keyframes v3dSwing{from{transform:perspective(700px) rotateY(-24deg)}to{transform:perspective(700px) rotateY(24deg)}}
.fx3d .soc-hero .soc-shield{animation:fadeUp .9s .1s var(--ease-expo) forwards,v3dSwing 8s 1.1s ease-in-out infinite alternate;filter:drop-shadow(0 18px 30px rgba(0,0,0,.6)) drop-shadow(0 0 26px rgba(200,147,90,.18))}
.fx3d .soc-door .soc-shield{animation:v3dSwing 8s ease-in-out infinite alternate}
.fx3d .bio-photo,.fx3d .soc-founder img{box-shadow:0 40px 90px rgba(0,0,0,.55)}
@media(prefers-reduced-motion:reduce){
  .gl .numbered-row.reveal,.gl .work-row.reveal,.gl .de-row.reveal,.gl .mirror-line.reveal,.gl .process-step.reveal,.gl .soc-step.reveal{transform:none}
}
`;
document.head.appendChild(css);
if (FINE && !REDUCED) document.documentElement.classList.add('fx3d');

/* ── page motion that needs no WebGL ───────────────────────── */
(function motion() {
  const root = document.documentElement;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const fx = document.createElement('style');
  fx.textContent = `
.v3d-progress{position:fixed;top:0;left:0;right:0;height:2px;z-index:1200;pointer-events:none}
.v3d-progress i{display:block;height:100%;background:linear-gradient(90deg,#6b4f2a,#daa76a);transform-origin:0 50%;transform:scaleX(0);box-shadow:0 0 12px rgba(218,167,106,.45)}
@media print{.v3d-progress{display:none}}

/* dividers draw themselves */
hr.divider.v3d-draw{border:0;height:1px;background:linear-gradient(90deg,transparent,var(--stone,#232019) 12%,var(--amber-dim,#8a6a3e) 50%,var(--stone,#232019) 88%,transparent);transform:scaleX(0);transition:transform 1.9s cubic-bezier(.16,1,.3,1)}
hr.divider.v3d-draw.on{transform:scaleX(1)}

/* the line you are reading holds the light */
.mirror-line{transition:color .8s ease,opacity .9s var(--ease-expo,ease),transform .9s var(--ease-expo,ease)}
.mirror-line.v3d-dim{color:rgba(160,154,144,.42)}

/* process steps: the numeral lights as its step arrives */
.process-step{position:relative}
.process-step::before{content:'';position:absolute;left:0;right:0;top:-1px;height:1px;background:linear-gradient(90deg,var(--amber,#c8935a),rgba(200,147,90,.12));transform:scaleX(0);transform-origin:0 50%;transition:transform 1.7s cubic-bezier(.16,1,.3,1) .15s}
.process-step.visible::before{transform:scaleX(1)}
.process-step .step-num{transition:color 1.8s ease .35s}
.process-step.visible .step-num{color:rgba(200,147,90,.6)}

/* pull-quotes: the rule draws, then the words arrive */
.post-pullquote.v3d-q{border-left-color:transparent;position:relative}
.post-pullquote.v3d-q::before{content:'';position:absolute;left:-2px;top:0;bottom:0;width:2px;background:var(--amber,#c8935a);transform:scaleY(0);transform-origin:50% 0;transition:transform 1.2s cubic-bezier(.16,1,.3,1)}
.post-pullquote.v3d-q p{opacity:0;transform:translateX(14px);transition:opacity 1s ease .25s,transform 1.1s cubic-bezier(.16,1,.3,1) .25s}
.post-pullquote.v3d-q.on::before{transform:scaleY(1)}
.post-pullquote.v3d-q.on p{opacity:1;transform:none}

/* pattern locator (the same three rings as /architecture) */
.v3d-locator{display:flex;align-items:center;gap:18px;margin:-6px 0 30px;padding:14px 0;border-top:1px solid var(--stone,#232019);border-bottom:1px solid var(--stone,#232019)}
.v3d-locator svg{width:56px;height:56px;flex-shrink:0;overflow:visible}
.v3d-locator .pm-ring{fill:none;stroke:var(--amber-dim,#8a6a3e);stroke-width:1;opacity:.8}
.v3d-locator .pm-ring.brk{stroke:#c0392b;stroke-width:1.4;opacity:1;transform-origin:center;transform-box:fill-box;animation:v3dBroken 2.6s steps(1,end) infinite,v3dTurn 22s linear infinite}
.v3d-locator .pm-orb{transform-origin:0 0;animation:v3dTurn var(--t,6s) linear infinite}
.v3d-locator .pm-orb circle{fill:var(--amber-glow,#daa76a)}
.v3d-locator .pm-core{fill:var(--amber,#c8935a)}
.v3d-locator b{display:block;font-family:var(--font-mono);font-size:10px;font-weight:400;letter-spacing:.2em;text-transform:uppercase;color:#d0604c;margin-bottom:6px}
.v3d-locator a{font-family:var(--font-mono);font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--amber,#c8935a);border-bottom:1px solid var(--amber-dim,#8a6a3e);padding-bottom:2px;transition:color .3s,border-color .3s}
.v3d-locator a:hover{color:var(--white,#f5f1e9);border-color:var(--amber,#c8935a)}
@keyframes v3dTurn{to{transform:rotate(360deg)}}
@keyframes v3dBroken{0%,100%{opacity:1}42%{opacity:.25}46%{opacity:1}71%{opacity:.4}74%{opacity:1}}
@media(prefers-reduced-motion:reduce){
  hr.divider.v3d-draw,.process-step::before,.post-pullquote.v3d-q::before,.post-pullquote.v3d-q p{transition:none;transform:none;opacity:1}
  .mirror-line.v3d-dim{color:inherit}
  .v3d-locator .pm-ring.brk,.v3d-locator .pm-orb{animation:none}
}
`;
  document.head.appendChild(fx);

  /* scroll progress (doubles as reading progress on posts) */
  const bar = document.createElement('div');
  bar.className = 'v3d-progress';
  bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML = '<i></i>';
  /* pages with their own progress rail (the Break Point quiz) keep theirs */
  if (!document.getElementById('progress-rail')) document.body.appendChild(bar);
  const mirror = Array.from($$('.mirror-line')).filter((el) => !el.closest('.nol'));   // the homepage scene lights its own
  let queued = false;
  const onScroll = () => {
    queued = false;
    const max = root.scrollHeight - window.innerHeight;
    bar.firstChild.style.transform = `scaleX(${max > 40 ? clamp(window.scrollY / max, 0, 1) : 0})`;
    if (mirror.length && !REDUCED) {
      /* only one line is lit: whichever sits nearest the reading line */
      const at = window.innerHeight * 0.46;
      let best = null, bd = 1e9;
      const box = mirror[0].parentNode.getBoundingClientRect();
      const live = box.top < window.innerHeight * 0.7 && box.bottom > window.innerHeight * 0.25;
      mirror.forEach((el) => {
        const r = el.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - at);
        if (d < bd) { bd = d; best = el; }
      });
      mirror.forEach((el) => el.classList.toggle('v3d-dim', live && el !== best));
    }
  };
  window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* things that arrive: only armed if they are still below the fold, so nothing flashes */
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    e.target.classList.add('on');
    if (e.target.dataset.v3dDecode) decode(e.target);
  }), { threshold: 0.35 });
  const below = (el) => el.getBoundingClientRect().top > window.innerHeight * 0.92;
  $$('hr.divider').filter(below).forEach((el) => { el.classList.add('v3d-draw'); io.observe(el); });
  $$('.post-pullquote').filter(below).forEach((el) => { el.classList.add('v3d-q'); io.observe(el); });

  /* mono labels resolve out of noise */
  const GLYPHS = '/\\<>_-=+*#01';
  function decode(el) {
    const txt = el.textContent, start = performance.now(), D = 480 + txt.length * 14;
    (function step() {
      const p = Math.min(1, (performance.now() - start) / D), n = Math.floor(p * txt.length);
      let out = txt.slice(0, n);
      for (let i = n; i < txt.length; i++) out += /\s/.test(txt[i]) ? txt[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      el.textContent = out;
      if (p < 1) requestAnimationFrame(step); else el.textContent = txt;
    })();
  }
  if (!REDUCED) {
    $$('.section-label, .apply-eyebrow, .post-callout-label, .de-label')
      .filter((el) => !el.children.length && el.textContent.trim().length < 48)
      .forEach((el) => { el.dataset.v3dDecode = '1'; io.observe(el); });
  }

  /* the four patterns essay: each pattern shows where it sits, and links into the field */
  if (/four-achievement-patterns/.test(location.pathname)) {
    const MAP = { runner: [3], fixer: [2], fader: [2, 3], fighter: [1] };
    const NAME = ['', 'I', 'II', 'III'], R = [0, 11, 21, 31];
    $$('.post-body h2, article h2, h2').forEach((h) => {
      const m = /the (runner|fixer|fader|fighter) achievement pattern/i.exec(h.textContent);
      if (!m || h.nextElementSibling?.classList.contains('v3d-locator')) return;
      const key = m[1].toLowerCase(), loops = MAP[key];
      let svg = '<svg viewBox="-36 -36 72 72" aria-hidden="true">';
      for (let k = 1; k <= 3; k++) {
        const c = 2 * Math.PI * R[k];
        svg += loops.includes(k)
          ? `<circle class="pm-ring brk" r="${R[k]}" stroke-dasharray="${(c * 0.8).toFixed(1)} ${(c * 0.2).toFixed(1)}"/>`
          : `<circle class="pm-ring" r="${R[k]}"/><g class="pm-orb" style="--t:${[0, 3.5, 8, 17][k]}s"><circle cx="${R[k]}" r="2.1"/></g>`;
      }
      svg += '<circle class="pm-core" r="2.6"/></svg>';
      const box = document.createElement('div');
      box.className = 'v3d-locator';
      box.innerHTML = `${svg}<div><b>Loop ${loops.map((k) => NAME[k]).join(' + ')} broken</b><a href="../architecture.html?pattern=${key}">See it in the field &rarr;</a></div>`;
      h.after(box);
    });
  }
})();

tilt('.pillar, .fit-card, .testimonial, .wel-door, .soc-enemy > div, .post-callout', { max: 4.5, lift: 8 });

const world = createWorld({ dust: quiet ? 320 : 700 });

/* ── builders ──────────────────────────────────────────────── */
const additive = (color, opacity = 1) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
});

function tubes(geometry, radius, color, opacity) {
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

/** a thin ring with instrument ticks and one orbiting spark */
function ring(r, color, { tube = 0.004, ticks = true, trail = 16 } = {}) {
  const grp = new THREE.Group();
  const mat = additive(color.clone());
  grp.add(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 180), mat));
  let tickMat = null;
  if (ticks) {
    const tp = [], n = Math.round(r * 60);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r0 = r * (i % 5 === 0 ? 0.95 : 0.975);
      tp.push(Math.cos(a) * r0, Math.sin(a) * r0, 0, Math.cos(a) * r, Math.sin(a) * r, 0);
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
    tickMat = lineMaterial({ color, opacity: 0.3 });
    grp.add(new THREE.LineSegments(tg, tickMat));
  }
  const dot = makeStars(trail, { maxPx: 160 });
  for (let i = 0; i < trail; i++) dot.setColor(i, color.clone().lerp(COLORS.white, i === 0 ? 0.7 : 0.2));
  dot.touch('color');
  grp.add(dot.points);
  return {
    grp, mat, tickMat, dot, r, color,
    /** place the spark + trail at angle a; k = brightness, S = world scale */
    spark(a, k, S) {
      for (let i = 0; i < trail; i++) {
        const b = a - i * 0.055 * (REDUCED ? 0 : 1), f = 1 - i / trail;
        dot.pos[i * 3] = Math.cos(b) * r; dot.pos[i * 3 + 1] = Math.sin(b) * r; dot.pos[i * 3 + 2] = 0;
        dot.size[i] = i === 0 ? 0.13 : 0.06 * f + 0.015;
        dot.alpha[i] = (i === 0 ? 1 : 0.45 * f * f) * k * (REDUCED && i > 0 ? 0 : 1);
      }
      dot.touch('pos', 'size', 'alpha');
      dot.material.uniforms.uGroupScale.value = S;
    },
  };
}

/* glyph — nested octahedra, the Vincere mark */
function glyph(el, sizeK = 0.46) {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const outer = tubes(new THREE.OctahedronGeometry(1), 0.009, COLORS.dim, 0.95);
  const mid = tubes(new THREE.OctahedronGeometry(0.62), 0.008, COLORS.amber, 0.9);
  const inner = tubes(new THREE.OctahedronGeometry(0.3), 0.008, COLORS.glow, 1);
  body.add(outer, mid, inner);
  const glow = makeStars(2, { maxPx: 700 });
  glow.setColor(0, COLORS.amber); glow.size[0] = 3.2;
  glow.setColor(1, COLORS.white); glow.size[1] = 0.5;
  glow.touch('color', 'size');
  g.add(glow.points);
  let S = 1, t0 = -1;
  const anchor = world.anchor(el, g, (r, u) => { S = r.width * u * sizeK; g.scale.setScalar(S); });
  world.onFrame((t) => {
    if (!anchor.on) return;
    if (t0 < 0) t0 = t;
    const e = REDUCED ? 1 : easeOutExpo(clamp((t - t0 - 0.3) / 2.2, 0, 1));
    const tt = REDUCED ? 0.6 : t;
    body.scale.setScalar(0.4 + 0.6 * e);
    body.rotation.set(0.42 + world.pointer.y * 0.3, (1 - e) * -3 + world.pointer.x * 0.45, 0);
    outer.rotation.y = tt * 0.2; mid.rotation.y = -tt * 0.33; mid.rotation.x = tt * 0.12;
    inner.rotation.y = tt * 0.65; inner.rotation.z = tt * 0.3;
    outer.userData.mat.opacity = 0.95 * e; mid.userData.mat.opacity = 0.9 * e; inner.userData.mat.opacity = e;
    glow.alpha[0] = 0.17 * e; glow.alpha[1] = 0.8 * e; glow.touch('alpha');
    glow.material.uniforms.uGroupScale.value = S;
  });
}

/* halo — three instrument rings turning behind a centred hero */
function halo(el, { px = 520, k = 0.5, y = 0 } = {}) {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const tones = [COLORS.amber, new THREE.Color('#a3987f'), new THREE.Color('#7a7062')];
  const rings = [0.56, 0.78, 1].map((r, i) => {
    const R = ring(r, tones[i], { tube: 0.0028 });
    body.add(R.grp);
    return R;
  });
  let S = 1, t0 = -1;
  const anchor = world.anchor(el, g, (r, u) => {
    S = Math.min(px, world.W * 0.47, world.H * 0.6) * u;   // px = ring radius
    g.scale.setScalar(S);
    g.position.y -= y * u;
  });
  world.onFrame((t) => {
    if (!anchor.on) return;
    if (t0 < 0) t0 = t;
    const e = REDUCED ? 1 : easeOutExpo(clamp((t - t0 - 0.2) / 2.6, 0, 1));
    const tt = REDUCED ? 1.4 : t;
    body.rotation.set(-0.5 + world.pointer.y * 0.14, world.pointer.x * 0.2, 0);
    body.scale.setScalar(0.72 + 0.28 * e);
    rings.forEach((R, i) => {
      R.grp.rotation.set(Math.sin(tt * 0.13 + i * 2.1) * 0.42, Math.cos(tt * 0.11 + i * 1.3) * 0.36, tt * (0.05 + i * 0.02) * (i % 2 ? -1 : 1));
      const b = k * e * (1 - i * 0.18);
      R.mat.color.copy(R.color).multiplyScalar(b);
      if (R.tickMat) R.tickMat.opacity = 0.32 * b;
      R.spark(tt * (0.5 - i * 0.14) + i * 2, b * 1.3, S);
    });
  });
}

/* align — "Alignment creates power." Three rings (inside · home · work)
   wander out of plane, then settle into one as the section arrives. */
function align(el) {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const tones = [COLORS.glow, COLORS.amber, new THREE.Color('#a08a6a')];
  const rings = [0.42, 0.7, 1].map((r, i) => {
    const R = ring(r, tones[i], { tube: 0.0055 });
    body.add(R.grp);
    return R;
  });
  const core = makeStars(2, { maxPx: 900 });
  core.setColor(0, COLORS.amber); core.setColor(1, COLORS.white);
  core.touch('color');
  body.add(core.points);
  // the axis that appears once everything lines up
  const beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1.25, 0, 0, 1.25, 0], 3));
  const beam = new THREE.Line(beamGeo, lineMaterial({ color: COLORS.glow, opacity: 0 }));
  body.add(beam);

  let S = 1, p = 0, pulse = 0, done = false;
  const anchor = world.anchor(el, g, (r, u) => { S = r.width * u * 0.42; g.scale.setScalar(S); });
  world.onFrame((t, dt) => {
    if (!anchor.on) return;
    const r = anchor.rect;
    const mid = (r.top + r.height / 2) / world.H;           // 1 = bottom of viewport, 0 = top
    const goal = REDUCED ? 1 : clamp((0.92 - mid) / 0.42, 0, 1);
    p += (goal - p) * damp(2.2, dt);
    const loose = 1 - p * p * (3 - 2 * p);
    const tt = REDUCED ? 0 : t;
    body.rotation.set(-0.95 + world.pointer.y * 0.12, 0.25 + world.pointer.x * 0.25, 0);
    rings.forEach((R, i) => {
      R.grp.rotation.set(
        loose * (1.1 * Math.sin(tt * 0.5 + i * 2.2) + (i - 1) * 0.6),
        loose * (1.0 * Math.cos(tt * 0.42 + i * 1.7) + (1 - i) * 0.5),
        tt * (0.1 + i * 0.05),
      );
      const b = 0.55 + p * 0.75 + pulse * 0.8;
      R.mat.color.copy(R.color).multiplyScalar(b);
      if (R.tickMat) R.tickMat.opacity = 0.3 * b;
      R.spark(tt * (1.5 - i * 0.45) + i * 2.1, clamp(b, 0, 1.4), S);
    });
    if (p > 0.97 && !done) { done = true; pulse = 1; el.classList.add('aligned'); }
    if (p < 0.6 && done) { done = false; el.classList.remove('aligned'); }
    pulse *= Math.exp(-dt * 1.6);
    const power = Math.pow(p, 4);
    beam.material.opacity = power * 0.75;
    core.size[0] = 0.5 + power * 1.3 + pulse * 1.1; core.alpha[0] = 0.12 + power * 0.3 + pulse * 0.3;
    core.size[1] = 0.08 + power * 0.1; core.alpha[1] = 0.5 + power * 0.5;
    core.touch('size', 'alpha');
    core.material.uniforms.uGroupScale.value = S;
  });
}

/* ── placement, by page type ───────────────────────────────── */
function slot(host, cls, html = '') {
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const s = document.createElement('div');
  s.className = 'v3d-slot ' + cls;
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = html;
  host.appendChild(s);
  return s;
}
const $ = (s) => document.querySelector(s);

function emblems() {
  /* inner pages with a plain title block: the mark sits beside the title */
  const header = $('.page-header');
  if (header) glyph(slot(header, 'v3d-glyph-slot'));

  /* homepage */
  const turn = $('.nol') ? null : $('.turn > div:first-child');   // the homepage scene takes this job now
  if (turn) {
    const s = document.createElement('div');
    s.className = 'v3d-align-slot';
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<span>Inside &middot; Home &middot; Work</span>';
    turn.appendChild(s);
    align(s);
  }

  /* centred heroes: rings behind the focal element */
  const HALOS = [
    ['.soc-hero .soc-shield', { px: 150, k: 0.7 }],
    ['.apply-hero-headline', { px: 600, k: 0.2 }],
    ['.bp-hero .bp-title', { px: 600, k: 0.2 }],
    ['.audit-hero h1', { px: 520, k: 0.2 }],
    ['.wel-mark', { px: 110, k: 0.6 }],
    ['.sub-portrait', { px: 96, k: 0.6 }],
    ['.nf-title', { px: 480, k: 0.2 }],
    ['.soc-door .soc-shield', { px: 100, k: 0.6 }],
  ];
  HALOS.forEach(([sel, opts]) => { const el = $(sel); if (el) halo(el, opts); });
}

if (world && !quiet) emblems();
