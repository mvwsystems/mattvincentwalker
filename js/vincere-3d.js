/* ═══════════════════════════════════════════════════════════════
   VINCERE 3D — shared scene kit for /map, /systems and /framework

   One fixed WebGL canvas sits behind the whole page. The DOM floats
   in front of it. 3D objects are "anchored" to placeholder elements,
   so they scroll with the page while the dust field around them moves
   in true perspective.
   ═══════════════════════════════════════════════════════════════ */
import * as THREE from './vendor/three.module.min.js';
export { THREE };

export const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export const COLORS = {
  amber: new THREE.Color('#c8935a'),
  glow: new THREE.Color('#daa76a'),
  dim: new THREE.Color('#8a6a3e'),
  ember: new THREE.Color('#b87333'),
  cream: new THREE.Color('#e8e2d8'),
  white: new THREE.Color('#f5f1e9'),
  steel: new THREE.Color('#7ba1c7'),
};

const FOV = 30;
const CAM_Z = 1000;
const TAN = Math.tan((FOV * Math.PI) / 360);

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** frame-rate independent damping factor */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
/** deterministic pseudo-random in [0,1) */
export const rand = (seed) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) {
    return false;
  }
}

/* ── shared styles ─────────────────────────────────────────── */
const css = document.createElement('style');
css.textContent = `
.v3d-canvas{position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;opacity:0;transition:opacity 1.6s ease}
.v3d-canvas.on{opacity:1}
.v3d-tilt{position:relative;transform-style:preserve-3d}
.v3d-glare{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .45s;border-radius:inherit;
  background:radial-gradient(380px circle at var(--gx,50%) var(--gy,50%),rgba(218,167,106,.13),transparent 62%)}
.v3d-tilt:hover>.v3d-glare{opacity:1}
`;
document.head.appendChild(css);

/* ── soft glow sprite ──────────────────────────────────────── */
let _glow = null;
export function glowTexture() {
  if (_glow) return _glow;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.09, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.36)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  _glow = new THREE.CanvasTexture(c);
  return _glow;
}

/* ── point sprites with per-point colour / size / alpha ────── */
const STAR_VERT = `
attribute vec3 aColor;
attribute float aSize;
attribute float aAlpha;
uniform float uPx;
uniform float uGroupScale;
uniform float uWrapH;
uniform float uOffsetY;
uniform float uMaxPx;
varying vec3 vColor;
varying float vAlpha;
void main(){
  vec3 p = position;
  if (uWrapH > 0.0) p.y = mod(p.y + uOffsetY + uWrapH * 0.5, uWrapH) - uWrapH * 0.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float s = aSize * uGroupScale * uPx / max(-mv.z, 1.0);
  vAlpha = aAlpha * min(1.0, s / 2.0);
  gl_PointSize = clamp(s, 2.0, uMaxPx);
  vColor = aColor;
  gl_Position = projectionMatrix * mv;
}`;
const STAR_FRAG = `
uniform sampler2D uMap;
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;
void main(){
  float a = texture2D(uMap, gl_PointCoord).a * vAlpha * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor, a);
}`;

const starMaterials = [];
let _px = 1000;

/**
 * A Points cloud whose colour, size (world units) and alpha can be
 * driven per point from JS. Returns typed arrays to write into; call
 * `touch('pos'|'color'|'size'|'alpha')` after changing one.
 */
export function makeStars(count, { maxPx = 220 } = {}) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const color = new Float32Array(count * 3).fill(1);
  const size = new Float32Array(count).fill(4);
  const alpha = new Float32Array(count).fill(1);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: glowTexture() },
      uPx: { value: _px },
      uGroupScale: { value: 1 },
      uWrapH: { value: 0 },
      uOffsetY: { value: 0 },
      uMaxPx: { value: maxPx * Math.min(window.devicePixelRatio || 1, 2) },
      uOpacity: { value: 1 },
    },
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  starMaterials.push(mat);
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const attr = { pos: 'position', color: 'aColor', size: 'aSize', alpha: 'aAlpha' };
  return {
    points, pos, color, size, alpha, material: mat, count,
    touch(...names) { names.forEach((n) => { geo.attributes[attr[n]].needsUpdate = true; }); },
    setColor(i, c) { color[i * 3] = c.r; color[i * 3 + 1] = c.g; color[i * 3 + 2] = c.b; },
  };
}

/** additive line material (colour = brightness) */
export function lineMaterial(opts = {}) {
  return new THREE.LineBasicMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending, ...opts,
  });
}

/* ── the world ─────────────────────────────────────────────── */
export function createWorld({ dust = 800 } = {}) {
  if (!webglOK()) {
    document.documentElement.classList.add('no-gl');
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.className = 'v3d-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    canvas.remove();
    document.documentElement.classList.add('no-gl');
    return null;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 5000);
  camera.position.z = CAM_Z;

  const world = {
    THREE, scene, camera, renderer, canvas,
    W: 1, H: 1,
    /** world units per CSS pixel on the z = 0 plane */
    u: 1,
    time: 0,
    /** smoothed pointer, -1..1 from viewport centre */
    pointer: { x: 0, y: 0, tx: 0, ty: 0 },
    scroll: window.scrollY,
    anchors: [],
    frames: [],
  };

  function resize() {
    // measure the canvas itself so the scene and getBoundingClientRect() share one coordinate space
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H || (W === world.W && H === world.H)) return;
    world.W = W; world.H = H;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    world.u = (2 * CAM_Z * TAN) / H;
    _px = (H * dpr) / (2 * TAN);
    starMaterials.forEach((m) => { m.uniforms.uPx.value = _px; });
  }
  resize();
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    world.pointer.tx = (e.clientX / world.W) * 2 - 1;
    world.pointer.ty = (e.clientY / world.H) * 2 - 1;
  }, { passive: true });

  /* dust — a tall volume that wraps vertically as the page scrolls */
  const WRAP = 1600;
  const n = Math.round(dust * (window.innerWidth < 700 ? 0.55 : 1));
  const d = makeStars(n, { maxPx: 90 });
  for (let i = 0; i < n; i++) {
    const z = -900 + rand(i * 3.1) * 1380;
    d.pos[i * 3] = (rand(i * 1.7 + 9) * 2 - 1) * 1500;
    d.pos[i * 3 + 1] = (rand(i * 2.3 + 4) * 2 - 1) * (WRAP / 2);
    d.pos[i * 3 + 2] = z;
    const near = z > 250;
    d.size[i] = near ? 5 + rand(i + 0.5) * 9 : 1.6 + rand(i + 0.5) * 3.2;
    d.alpha[i] = near ? 0.05 + rand(i * 5.1) * 0.08 : 0.12 + rand(i * 5.1) * 0.5;
    const c = COLORS.cream.clone().lerp(COLORS.amber, rand(i * 7.7));
    d.setColor(i, c);
  }
  d.material.uniforms.uWrapH.value = WRAP;
  scene.add(d.points);
  world.dust = d;

  /**
   * Pin a THREE object to a DOM element. Each frame the object is moved
   * to the element's centre on the z = 0 plane; `update(rect, u)` lets
   * the caller size it.
   */
  world.anchor = (el, obj, update) => {
    scene.add(obj);
    const a = { el, obj, update, rect: null, on: false };
    world.anchors.push(a);
    return a;
  };
  world.onFrame = (fn) => { world.frames.push(fn); };

  /** world-space vector → CSS pixel position in the viewport */
  const _v = new THREE.Vector3();
  world.toScreen = (v, out) => {
    _v.copy(v).project(camera);
    out.x = (_v.x * 0.5 + 0.5) * world.W;
    out.y = (-_v.y * 0.5 + 0.5) * world.H;
    return out;
  };

  const clock = new THREE.Clock();
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (document.hidden) return;
    world.time += dt;
    const p = world.pointer;
    const k = damp(4, dt);
    p.x += (p.tx - p.x) * k;
    p.y += (p.ty - p.y) * k;
    world.scroll += (window.scrollY - world.scroll) * (REDUCED ? 1 : damp(9, dt));

    d.material.uniforms.uOffsetY.value = world.scroll * world.u + (REDUCED ? 0 : world.time * 5);
    d.points.position.x = -p.x * 14;
    d.points.position.y = p.y * 8;

    for (const a of world.anchors) {
      const r = a.el.getBoundingClientRect();
      const on = r.width > 0 && r.bottom > -world.H * 0.4 && r.top < world.H * 1.4;
      a.on = on;
      a.obj.visible = on;
      if (!on) continue;
      a.rect = r;
      a.obj.position.set(
        (r.left + r.width / 2 - world.W / 2) * world.u,
        -(r.top + r.height / 2 - world.H / 2) * world.u,
        0,
      );
      if (a.update) a.update(r, world.u);
    }
    for (const fn of world.frames) fn(world.time, dt);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(() => {
    frame();
    canvas.classList.add('on');
    document.documentElement.classList.add('gl');
  });
  return world;
}

/* ── CSS 3D tilt with glare, for cards ─────────────────────── */
export function tilt(selector, { max = 6, lift = 10 } = {}) {
  if (!FINE || REDUCED) return;
  document.querySelectorAll(selector).forEach((el) => {
    if (el.classList.contains('v3d-tilt')) return;
    el.classList.add('v3d-tilt');
    const glare = document.createElement('span');
    glare.className = 'v3d-glare';
    el.appendChild(glare);
    let timer = 0;
    el.addEventListener('pointerenter', () => {
      clearTimeout(timer);
      el.style.transitionDelay = '0s';
      el.style.transition = 'transform .16s ease-out, border-color .4s, box-shadow .4s, background .4s';
    });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = clamp((e.clientX - r.left) / r.width, 0, 1);
      const py = clamp((e.clientY - r.top) / r.height, 0, 1);
      el.style.transform = `perspective(900px) rotateX(${((0.5 - py) * max * 2).toFixed(2)}deg) rotateY(${((px - 0.5) * max * 2).toFixed(2)}deg) translateZ(${lift}px)`;
      el.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
    });
    el.addEventListener('pointerleave', () => {
      el.style.transition = 'transform .8s cubic-bezier(.16,1,.3,1), border-color .4s, box-shadow .4s, background .4s';
      el.style.transform = '';
      timer = setTimeout(() => { el.style.transition = ''; }, 800);
    });
  });
}
