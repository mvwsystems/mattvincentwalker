/* ═══════════════════════════════════════════════════════════════
   /map — the Dimensional Map as a navigable 3D constellation.
   Data comes from window.VMAP (defined inline in map.html).
   ═══════════════════════════════════════════════════════════════ */
import {
  THREE, COLORS, REDUCED, FINE, createWorld, makeStars, lineMaterial, tilt,
  clamp, lerp, damp, easeOutExpo,
} from './vincere-3d.js';

const V = window.VMAP;
const stage = document.getElementById('atlasStage');
const panel = document.getElementById('detailPanel');
const labelLayer = document.getElementById('atlasLabels');
const chips = [...document.querySelectorAll('.atlas-chips button')];
const cursorRing = () => document.querySelector('.custom-cursor');

/* ── graph ─────────────────────────────────────────────────── */
const CAT_R = 190;
const sr = (s) => { const x = Math.sin(s) * 10000; return x - Math.floor(x); };
const nodes = [];
const catStart = [];
const catCenter = [];
// The six dimensions sit on the six vertices of an octahedron — the Vincere glyph, at scale.
const VERTS = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]];
const TILT = new THREE.Euler(0.5, 0.35, 0.42);
V.mapNames.forEach((cat, ci) => {
  catStart.push(nodes.length);
  const n = new THREE.Vector3(...VERTS[ci]).applyEuler(TILT).normalize();
  const c = n.clone().multiplyScalar(CAT_R);
  catCenter.push(c);
  // each cluster is a ring facing outward from the centre
  const up = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(n, up).normalize();
  const w = new THREE.Vector3().crossVectors(n, u).normalize();
  cat.forEach((name, ni) => {
    const sa = (ni / cat.length) * Math.PI * 2 + ci * 0.6;
    const subR = 60 + sr(ci * 100 + ni) * 26;
    const out = Math.sin(sa * 2) * 16 + (sr(ci * 50 + ni * 7) - 0.5) * 22;
    nodes.push({
      i: nodes.length, name, cat: ci,
      full: V.catData[ci].entries[ni][0],
      def: V.catData[ci].entries[ni][1],
      base: c.clone()
        .addScaledVector(u, Math.cos(sa) * subR)
        .addScaledVector(w, Math.sin(sa) * subR)
        .addScaledVector(n, out),
      pos: new THREE.Vector3(),
      sx: -999, sy: -999, depth: 0,
      size: 0, alpha: 0, links: new Set(),
    });
  });
});

const edges = [];
V.mapNames.forEach((cat, ci) => {
  const s = catStart[ci];
  for (let i = 0; i < cat.length; i++) {
    edges.push({ a: s + i, b: s + ((i + 1) % cat.length), cross: false, reason: V.intraReasons[ci][i], type: null });
  }
});
V.crossConnections.forEach(([ci, ni, cj, nj, reason, type]) => {
  edges.push({ a: catStart[ci] + ni, b: catStart[cj] + nj, cross: true, reason, type });
});
edges.forEach((e, k) => {
  e.k = k; e.cur = 0; e.phase = sr(k * 3.3); e.speed = 0.1 + sr(k * 9.1) * 0.08;
  nodes[e.a].links.add(e.b); nodes[e.b].links.add(e.a);
});
const intra = edges.filter((e) => !e.cross);
const cross = edges.filter((e) => e.cross);

const colors = V.catColors.map((h) => new THREE.Color(h));

/* ── state ─────────────────────────────────────────────────── */
let selected = -1, hover = -1, filter = -1;
let world = null;
const view = {
  yaw: 0.5, pitch: 0.34, yawGoal: 0.5, pitchGoal: 0.34,
  zoom: 1, zoomGoal: 1, userZoom: 1,
  focus: new THREE.Vector3(), focusGoal: new THREE.Vector3(),
  shift: 0, lastTouch: -10,
};

/* ── detail panel (pure DOM — works without WebGL) ─────────── */
function renderPanel() {
  if (selected < 0) {
    panel.classList.remove('open');
    panel.innerHTML = '<div class="detail-empty"><div class="icon">&#9678;</div><p>Select any node on the map to reveal its connections and the reasoning behind each link.</p></div>';
    return;
  }
  const node = nodes[selected];
  const conns = [];
  edges.forEach((e) => {
    if (e.a === selected || e.b === selected) {
      const o = nodes[e.a === selected ? e.b : e.a];
      conns.push({ o, cross: e.cross, reason: e.reason, type: e.type });
    }
  });
  conns.sort((x, y) => (y.cross ? 1 : 0) - (x.cross ? 1 : 0));
  let html = `<button class="detail-close" type="button" aria-label="Close">&times;</button>
    <div class="detail-content"><div class="detail-header">
    <div class="detail-cat-label" style="color:${V.catColors[node.cat]}">${V.catData[node.cat].name}</div>
    <div class="detail-title">${node.full}</div>
    <div class="detail-def">${node.def}</div></div>
    <div class="connections-label">${conns.length} Connection${conns.length !== 1 ? 's' : ''}</div>`;
  conns.forEach((c) => {
    html += `<button type="button" class="connection-card" data-node="${c.o.i}">
      <div class="connection-card-header"><div class="connection-dot" style="background:${V.catColors[c.o.cat]}"></div>
      <div class="connection-name">${c.o.name}</div><div class="connection-cat">${V.catData[c.o.cat].short}</div></div>
      <div class="connection-type ${c.cross ? 'cross' : 'intra'}">${c.cross && c.type ? V.typeLabels[c.type] : 'Within Category'}</div>
      <div class="connection-reason">${c.reason}</div></button>`;
  });
  html += '</div>';
  panel.innerHTML = html;
  panel.scrollTop = 0;
  panel.classList.add('open');
}
panel.addEventListener('click', (e) => {
  if (e.target.closest('.detail-close')) { select(-1); return; }
  const card = e.target.closest('.connection-card');
  if (card) select(parseInt(card.dataset.node, 10));
});

function unwrap(target, current) {
  const two = Math.PI * 2;
  return target + Math.round((current - target) / two) * two;
}
/** turn the constellation so that point v comes to the front */
function face(v) {
  // …but a little off-axis, so it never sits directly in front of the hub
  view.yawGoal = unwrap(Math.atan2(-v.x, v.z) + 0.34, view.yawGoal);
  view.pitchGoal = clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)) * 0.9 + 0.16, -1.2, 1.2);
}

function select(i) {
  selected = i;
  if (world) view.lastTouch = world.time;
  if (i >= 0) {
    const n = nodes[i];
    if (filter >= 0 && n.cat !== filter) setFilter(-1, true);
    view.focusGoal.copy(n.base).multiplyScalar(0.5);
    view.zoomGoal = 1.3;
    face(n.base);
  } else if (filter < 0) {
    view.focusGoal.set(0, 0, 0);
    view.zoomGoal = 1;
    view.pitchGoal = 0.34;
  } else {
    setFilter(filter, true);
  }
  nodes.forEach((n) => {
    if (!n.el) return;
    n.el.classList.toggle('sel', n.i === i);
    n.el.classList.toggle('conn', i >= 0 && nodes[i].links.has(n.i));
  });
  document.querySelectorAll('.entry.is-selected').forEach((el) => el.classList.remove('is-selected'));
  if (i >= 0) {
    const card = document.querySelector(`.entry[data-node="${i}"]`);
    if (card) card.classList.add('is-selected');
  }
  renderPanel();
  document.getElementById("atlas").classList.toggle("has-panel", i >= 0);
  if (i >= 0 && window.innerWidth <= 900) {
    const r = panel.getBoundingClientRect();
    if (r.top > window.innerHeight - 140) panel.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'nearest' });
  }
}

function setFilter(ci, keepSelection) {
  filter = ci;
  chips.forEach((b) => b.classList.toggle('active', parseInt(b.dataset.filter, 10) === ci));
  if (world) view.lastTouch = world.time;
  if (!keepSelection && selected >= 0) { selected = -1; select(-1); return; }
  if (selected >= 0) return;
  if (ci >= 0) {
    view.focusGoal.copy(catCenter[ci]).multiplyScalar(0.62);
    view.zoomGoal = 1.4;
    face(catCenter[ci]);
  } else {
    view.focusGoal.set(0, 0, 0);
    view.zoomGoal = 1;
    view.pitchGoal = 0.34;
  }
}
chips.forEach((b) => b.addEventListener('click', () => setFilter(parseInt(b.dataset.filter, 10), false)));

/* taxonomy cards → map */
document.querySelectorAll('.entry[data-node]').forEach((el) => {
  el.addEventListener('click', () => {
    select(parseInt(el.dataset.node, 10));
    const target = document.documentElement.classList.contains('no-gl') ? panel : document.getElementById('atlas');
    target.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
  });
});
tilt('.entry', { max: 5, lift: 8 });

document.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => {
  const z = b.dataset.zoom;
  if (z === 'reset') {
    view.userZoom = 1; setFilter(-1, false); select(-1);
    view.pitchGoal = 0.34;
  } else {
    view.userZoom = clamp(view.userZoom * (z === 'in' ? 1.25 : 0.8), 0.6, 2.6);
  }
  if (world) view.lastTouch = world.time;
}));

renderPanel();

/* ── 3D ────────────────────────────────────────────────────── */
world = createWorld({ dust: 650 });
if (world) init3D();

function init3D() {
  const root = new THREE.Group();
  const rot = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(rot); rot.add(pivot);

  /* nodes: halo + hot core */
  const N = nodes.length;
  const halo = makeStars(N, { maxPx: 260 });
  const core = makeStars(N, { maxPx: 60 });
  nodes.forEach((n, i) => {
    halo.setColor(i, colors[n.cat]);
    core.setColor(i, colors[n.cat].clone().lerp(COLORS.white, 0.65));
  });
  halo.touch('color'); core.touch('color');

  /* edges */
  const SEG = 28;
  const intraPos = new Float32Array(intra.length * 6);
  const intraCol = new Float32Array(intra.length * 6);
  const intraGeo = new THREE.BufferGeometry();
  intraGeo.setAttribute('position', new THREE.BufferAttribute(intraPos, 3));
  intraGeo.setAttribute('color', new THREE.BufferAttribute(intraCol, 3));
  const intraLines = new THREE.LineSegments(intraGeo, lineMaterial({ vertexColors: true }));
  intraLines.frustumCulled = false;

  const crossPos = new Float32Array(cross.length * SEG * 6);
  const crossCol = new Float32Array(cross.length * SEG * 6);
  const crossGeo = new THREE.BufferGeometry();
  crossGeo.setAttribute('position', new THREE.BufferAttribute(crossPos, 3));
  crossGeo.setAttribute('color', new THREE.BufferAttribute(crossCol, 3));
  const crossLines = new THREE.LineSegments(crossGeo, lineMaterial({ vertexColors: true }));
  crossLines.frustumCulled = false;

  /* light travelling along every edge */
  const pulses = makeStars(edges.length, { maxPx: 80 });
  edges.forEach((e, k) => {
    pulses.setColor(k, e.cross ? COLORS.glow : colors[nodes[e.a].cat].clone().lerp(COLORS.white, 0.3));
    pulses.size[k] = e.cross ? 13 : 10;
  });
  pulses.touch('color', 'size');

  /* hub: the Vincere glyph, with a faint spoke to each dimension */
  const hub = new THREE.Group();
  const octa = (r, color, op) => {
    const m = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.OctahedronGeometry(r)),
      lineMaterial({ color, opacity: op }),
    );
    hub.add(m);
    return m;
  };
  const hubOuter = octa(24, COLORS.amber, 0.55);
  const hubInner = octa(13, COLORS.glow, 0.7);
  const hubGlow = makeStars(1, { maxPx: 400 });
  hubGlow.setColor(0, COLORS.amber); hubGlow.size[0] = 190; hubGlow.alpha[0] = 0.16;
  hubGlow.touch('color', 'size', 'alpha');
  hub.add(hubGlow.points);
  const spokePos = [];
  catCenter.forEach((c, i) => {
    spokePos.push(0, 0, 0, c.x, c.y, c.z);
    // scaffold: the twelve edges of the octahedron
    catCenter.forEach((d, j) => { if (j > i && c.distanceTo(d) < CAT_R * 1.6) spokePos.push(c.x, c.y, c.z, d.x, d.y, d.z); });
  });
  const spokeGeo = new THREE.BufferGeometry();
  spokeGeo.setAttribute('position', new THREE.Float32BufferAttribute(spokePos, 3));
  const spokes = new THREE.LineSegments(spokeGeo, lineMaterial({ color: COLORS.amber, opacity: 0.07 }));

  /* selection ring (billboarded) */
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.93, 1, 72),
    new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0 }),
  );
  const ring2 = ring.clone(); ring2.material = ring.material.clone();

  pivot.add(spokes, hub, crossLines, intraLines, pulses.points, halo.points, core.points, ring, ring2);

  /* labels */
  nodes.forEach((n) => {
    const el = document.createElement('div');
    el.className = 'atlas-label';
    el.textContent = n.name;
    labelLayer.appendChild(el);
    n.el = el;
  });
  const catLabels = V.catData.map((c, ci) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'atlas-cat';
    el.style.setProperty('--c', V.catColors[ci]);
    el.textContent = c.short;
    el.addEventListener('click', () => setFilter(filter === ci ? -1 : ci, false));
    labelLayer.appendChild(el);
    return { el, at: catCenter[ci].clone().multiplyScalar(1.42) };
  });

  /* fit + anchor */
  let S = 1;
  const desktop = () => window.innerWidth > 900;
  const anchor = world.anchor(stage, root, (r, u) => {
    const d = desktop();
    const fitPx = Math.min(r.width * (d ? 0.3 : 0.44), r.height * (d ? 0.4 : 0.4));
    S = (fitPx / 245) * u * view.zoom * view.userZoom;
    root.scale.setScalar(S);
    root.position.x += view.shift * u;
    root.position.y += (d ? -14 : 34) * u;   // mobile: clear the controls at the bottom
  });

  /* pointer */
  let drag = null;
  const pick = (x, y, radius) => {
    let best = -1, bd = radius;
    for (const n of nodes) {
      if (n.alpha < 0.25) continue;
      const dd = Math.hypot(n.sx - x, n.sy - y) - n.depth * 4;
      if (dd < bd) { bd = dd; best = n.i; }
    }
    return best;
  };
  const local = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a')) return;
    drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId, touch: e.pointerType === 'touch' };
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  });
  stage.addEventListener('pointermove', (e) => {
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      drag.moved = true;
      stage.classList.add('dragging');
      view.yawGoal += dx * 0.0062;
      view.pitchGoal = clamp(view.pitchGoal + dy * 0.0048, -1.35, 1.35);
      drag.x = e.clientX; drag.y = e.clientY;
      view.lastTouch = world.time;
      return;
    }
    if (e.pointerType === 'touch') return;
    const [x, y] = local(e);
    const h = e.target.closest('button, a') ? -1 : pick(x, y, 22);
    if (h !== hover) {
      if (hover >= 0) nodes[hover].el.classList.remove('hov');
      hover = h;
      if (hover >= 0) nodes[hover].el.classList.add('hov');
      const c = cursorRing();
      if (c) c.classList.toggle('hovering', hover >= 0);
    }
  });
  const end = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const wasDrag = drag.moved;
    const wasTouch = drag.touch;
    drag = null;
    stage.classList.remove('dragging');
    if (e.type === 'pointercancel' || wasDrag) return;
    const [x, y] = local(e);
    const hit = pick(x, y, wasTouch ? 34 : 24);
    if (hit >= 0) select(hit === selected ? -1 : hit);
    else if (selected >= 0) select(-1);
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('pointerleave', () => {
    if (hover >= 0) { nodes[hover].el.classList.remove('hov'); hover = -1; }
  });
  stage.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;   // plain scroll keeps scrolling the page
    e.preventDefault();
    view.userZoom = clamp(view.userZoom * (e.deltaY > 0 ? 0.94 : 1.06), 0.6, 2.6);
    view.lastTouch = world.time;
  }, { passive: false });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && selected >= 0) select(-1); });

  const headEl = document.querySelector(".atlas-head");

  /* frame */
  const v = new THREE.Vector3();
  const scr = { x: 0, y: 0 };
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  let t0 = -1;
  const putColor = (arr, o, c, k) => { arr[o] = c.r * k; arr[o + 1] = c.g * k; arr[o + 2] = c.b * k; };
  const bez = (a, c, b, t, out) => {
    const m = 1 - t;
    out.set(
      m * m * a.x + 2 * m * t * c.x + t * t * b.x,
      m * m * a.y + 2 * m * t * c.y + t * t * b.y,
      m * m * a.z + 2 * m * t * c.z + t * t * b.z,
    );
    return out;
  };
  const ctrl = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3();

  world.onFrame((t, dt) => {
    if (!anchor.on) return;
    if (t0 < 0) t0 = t;
    const it = REDUCED ? 99 : t - t0;

    /* camera-ish */
    const idle = !drag && selected < 0 && filter < 0 && hover < 0 && t - view.lastTouch > 2.5 && !REDUCED;
    if (idle) view.yawGoal += dt * 0.07;
    const snap = REDUCED ? 1 : 0;
    view.yaw += (view.yawGoal - view.yaw) * (snap || damp(4.5, dt));
    view.pitch += (view.pitchGoal - view.pitch) * (snap || damp(4.5, dt));
    view.zoom += (view.zoomGoal - view.zoom) * (snap || damp(3.5, dt));
    view.focus.lerp(view.focusGoal, snap || damp(3.5, dt));
    const shiftGoal = desktop() ? (selected >= 0 ? -175 : 80) : 0;
    view.shift += (shiftGoal - view.shift) * (snap || damp(4, dt));
    rot.rotation.set(view.pitch + world.pointer.y * 0.05, view.yaw + world.pointer.x * 0.07, 0);
    pivot.position.copy(view.focus).negate();
    root.updateMatrixWorld(true);
    const m = pivot.matrixWorld;

    /* nodes */
    const sel = selected >= 0 ? nodes[selected] : null;
    const kLook = damp(8, dt);
    for (const n of nodes) {
      const e = easeOutExpo(clamp((it - 0.2 - n.cat * 0.14 - (n.i - catStart[n.cat]) * 0.035) / 1.9, 0, 1));
      n.pos.copy(n.base).multiplyScalar(e);
      if (!REDUCED) {
        n.pos.x += Math.sin(t * 0.5 + n.i * 0.7) * 3;
        n.pos.y += Math.cos(t * 0.4 + n.i * 0.5) * 2.2;
        n.pos.z += Math.sin(t * 0.3 + n.i * 0.9) * 3;
      }
      let size = 62, alpha = 0.95;
      if (filter >= 0 && n.cat !== filter) alpha = 0.1;
      if (sel) {
        if (n === sel) { size = 110; alpha = 1; }
        else if (sel.links.has(n.i)) { size = 70; alpha = 1; }
        else alpha = 0.09;
      }
      if (n.i === hover) { size *= 1.4; alpha = Math.max(alpha, 0.9); }
      n.size += (size - n.size) * kLook;
      n.alpha += (alpha * e - n.alpha) * kLook;
      const i3 = n.i * 3;
      halo.pos[i3] = core.pos[i3] = n.pos.x;
      halo.pos[i3 + 1] = core.pos[i3 + 1] = n.pos.y;
      halo.pos[i3 + 2] = core.pos[i3 + 2] = n.pos.z;
      halo.size[n.i] = n.size;
      halo.alpha[n.i] = n.alpha * 0.8;
      core.size[n.i] = n.size * 0.26;
      core.alpha[n.i] = n.alpha;
    }
    halo.touch('pos', 'size', 'alpha'); core.touch('pos', 'size', 'alpha');
    halo.material.uniforms.uGroupScale.value = S;
    core.material.uniforms.uGroupScale.value = S;
    pulses.material.uniforms.uGroupScale.value = S;
    hubGlow.material.uniforms.uGroupScale.value = S;

    /* edges */
    const edgeIn = clamp((it - 1.5) / 1.4, 0, 1);
    const kEdge = damp(7, dt);
    const target = (e) => {
      const A = nodes[e.a], B = nodes[e.b];
      let k = e.cross ? 0.2 : 0.42;
      if (filter >= 0 && (A.cat !== filter || B.cat !== filter)) k = (A.cat === filter || B.cat === filter) && e.cross ? 0.1 : 0.03;
      if (sel) k = (e.a === selected || e.b === selected) ? 1.25 : 0.03;
      else if (hover >= 0 && (e.a === hover || e.b === hover)) k = 0.95;
      return k * edgeIn;
    };
    intra.forEach((e, j) => {
      e.cur += (target(e) - e.cur) * kEdge;
      const A = nodes[e.a].pos, B = nodes[e.b].pos, o = j * 6;
      intraPos[o] = A.x; intraPos[o + 1] = A.y; intraPos[o + 2] = A.z;
      intraPos[o + 3] = B.x; intraPos[o + 4] = B.y; intraPos[o + 5] = B.z;
      const c = colors[nodes[e.a].cat];
      putColor(intraCol, o, c, e.cur); putColor(intraCol, o + 3, c, e.cur);
    });
    cross.forEach((e, j) => {
      e.cur += (target(e) - e.cur) * kEdge;
      const A = nodes[e.a].pos, B = nodes[e.b].pos;
      ctrl.addVectors(A, B).multiplyScalar(0.5 * 0.42);
      const ca = colors[nodes[e.a].cat], cb = colors[nodes[e.b].cat];
      bez(A, ctrl, B, 0, p0);
      for (let s = 0; s < SEG; s++) {
        const o = (j * SEG + s) * 6;
        const tb = (s + 1) / SEG;
        bez(A, ctrl, B, tb, p1);
        crossPos[o] = p0.x; crossPos[o + 1] = p0.y; crossPos[o + 2] = p0.z;
        crossPos[o + 3] = p1.x; crossPos[o + 4] = p1.y; crossPos[o + 5] = p1.z;
        // blend endpoint colours through amber so the arc reads as a bridge
        const ta = s / SEG;
        col.copy(ca).lerp(COLORS.amber, Math.sin(ta * Math.PI) * 0.8).lerp(cb, ta * ta);
        putColor(crossCol, o, col, e.cur);
        col.copy(ca).lerp(COLORS.amber, Math.sin(tb * Math.PI) * 0.8).lerp(cb, tb * tb);
        putColor(crossCol, o + 3, col, e.cur);
        p0.copy(p1);
      }
    });
    intraGeo.attributes.position.needsUpdate = true; intraGeo.attributes.color.needsUpdate = true;
    crossGeo.attributes.position.needsUpdate = true; crossGeo.attributes.color.needsUpdate = true;

    /* pulses */
    edges.forEach((e, k) => {
      let tt = (t * e.speed + e.phase) % 1;
      if (sel && e.b === selected) tt = 1 - tt;
      const A = nodes[e.a].pos, B = nodes[e.b].pos;
      if (e.cross) { ctrl.addVectors(A, B).multiplyScalar(0.21); bez(A, ctrl, B, tt, v); }
      else v.lerpVectors(A, B, tt);
      pulses.pos[k * 3] = v.x; pulses.pos[k * 3 + 1] = v.y; pulses.pos[k * 3 + 2] = v.z;
      pulses.alpha[k] = REDUCED ? 0 : Math.sin(tt * Math.PI) * clamp(e.cur * 1.6, 0, 1);
    });
    pulses.touch('pos', 'alpha');

    /* hub */
    const hubIn = clamp(it / 1.2, 0, 1);
    hubOuter.rotation.y = t * 0.22; hubOuter.rotation.x = t * 0.09;
    hubInner.rotation.y = -t * 0.4; hubInner.rotation.z = t * 0.17;
    const hubK = (sel ? 0.14 : filter >= 0 ? 0.35 : 1) * hubIn;
    hubOuter.material.opacity = 0.55 * hubK; hubInner.material.opacity = 0.7 * hubK;
    hubGlow.alpha[0] = 0.16 * hubK + (REDUCED ? 0 : Math.sin(t * 1.3) * 0.025); hubGlow.touch('alpha');
    spokes.material.opacity = 0.085 * edgeIn * (sel ? 0.35 : 1);

    /* selection ring */
    q.copy(rot.quaternion).invert();
    [ring, ring2].forEach((r, j) => {
      r.quaternion.copy(q);
      if (sel) {
        r.position.copy(sel.pos);
        r.material.color.copy(colors[sel.cat]);
        const ph = REDUCED ? 0.5 : ((t * 0.5 + j * 0.5) % 1);
        r.scale.setScalar(j === 0 ? 15 : 15 + ph * 22);
        r.material.opacity += ((j === 0 ? 0.9 : (1 - ph) * 0.55) - r.material.opacity) * damp(10, dt);
      } else {
        r.material.opacity += (0 - r.material.opacity) * damp(10, dt);
      }
    });

    /* labels */
    const rect = anchor.rect;
    const R = 250 * S;
    const labelIn = clamp((it - 1.7) / 1.1, 0, 1);
    // keep labels from running under the headline on desktop
    const hr = desktop() ? headEl.getBoundingClientRect() : null;
    const headR = hr ? hr.right - rect.left + 30 : -1, headB = hr ? hr.bottom - rect.top + 24 : -1;
    for (const n of nodes) {
      v.copy(n.pos).applyMatrix4(m);
      n.depth = clamp(v.z / R, -1, 1);
      world.toScreen(v, scr);
      n.sx = scr.x - rect.left; n.sy = scr.y - rect.top;
      const near = (n.depth + 1) / 2;
      let a = clamp((near - 0.34) / 0.36, 0.05, 1);
      if (sel) a = n === sel || sel.links.has(n.i) ? 1 : 0;
      else if (filter >= 0) a = n.cat === filter ? 1 : 0.06;
      if (n.i === hover) a = 1;
      a *= labelIn;
      if (n.sx < headR && n.sy < headB && n !== sel) a *= 0.12;
      const sc = lerp(0.82, 1.1, near);
      const lift = 9 + (n.size * S / world.u) * 0.13;
      n.el.style.transform = `translate3d(${n.sx.toFixed(1)}px,${(n.sy - lift).toFixed(1)}px,0) translate(-50%,-100%) scale(${sc.toFixed(3)})`;
      n.el.style.opacity = a.toFixed(3);
      n.el.style.zIndex = n === sel ? 3 : (n.i === hover ? 2 : 1);
    }
    catLabels.forEach((c, ci) => {
      v.copy(c.at).applyMatrix4(m);
      const near = (clamp(v.z / R, -1, 1) + 1) / 2;
      world.toScreen(v, scr);
      let a = lerp(0.18, 0.95, near) * labelIn;
      if (sel) a *= nodes[selected].cat === ci ? 1 : 0.15;
      else if (filter >= 0) a *= filter === ci ? 1 : 0.2;
      c.el.style.transform = `translate3d(${(scr.x - rect.left).toFixed(1)}px,${(scr.y - rect.top).toFixed(1)}px,0) translate(-50%,-50%)`;
      c.el.style.opacity = a.toFixed(3);
    });
  });
}
