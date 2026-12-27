/* ═══════════════════════════════════════════════════════════════
   DEEP END FX — the descent, shared by every page in The Deep End.

   One plain script tag per page. Everything is found by selector or
   by the page's path, so the pages stay plain HTML:
     · a depth gauge on the right edge that reads deeper as you scroll
     · light through water (caustics) at the top of the hub, fading as
       you go down, leaning toward the pointer
     · hub rows that light up under the pointer and send a sonar ping
     · a "next dive" panel above the footer that leads to the next page
   Respects prefers-reduced-motion: no animation, same information.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = window.matchMedia('(pointer: fine)').matches;
  var path = location.pathname.replace(/index\.html$/, '');
  var inSub = /\/deep-end\/$/.test(path);
  var up = inSub ? '../' : '';

  /* The order of the dive. depth = metres shown at the bottom of each page. */
  var DIVES = [
    { key: 'deep-end', href: up + 'deep-end/', name: 'The Deep End', line: 'Where the scaffolding is kept.', depth: 40 },
    { key: 'framework', href: up + 'framework.html', name: 'The Vincere OS', line: 'Three nested loops, fifteen points of transformation, one comparator.', depth: 120 },
    { key: 'systems', href: up + 'systems.html', name: 'The Systems Library', line: '703 systems from thirty-one disciplines, one at a time.', depth: 260 },
    { key: 'architecture', href: up + 'architecture.html', name: 'The Field Architecture', line: 'Levels, loops, cascades and the state vector that governs them.', depth: 480 },
    { key: 'map', href: up + 'map.html', name: 'The Map', line: 'Every piece of the work, laid out as one territory.', depth: 700 }
  ];
  var here = -1;
  DIVES.forEach(function (d, i) {
    if (d.key === 'deep-end' ? inSub : new RegExp('/' + d.key + '(\\.html)?$').test(path)) here = i;
  });
  if (here < 0) return;
  var dive = DIVES[here];
  var top = here === 0 ? 0 : DIVES[here - 1].depth;

  /* ── styles ─────────────────────────────────────────────── */
  var css = document.createElement('style');
  css.textContent = [
    '.dfx-gauge{position:fixed;right:22px;top:50%;transform:translateY(-50%);height:min(56vh,460px);width:44px;z-index:900;pointer-events:none;font-family:var(--font-mono,"JetBrains Mono",monospace)}',
    '.dfx-gauge .dfx-rail{position:absolute;right:6px;top:0;bottom:0;width:1px;background:linear-gradient(to bottom,rgba(200,147,90,.08),rgba(200,147,90,.45))}',
    '.dfx-gauge .dfx-tick{position:absolute;right:6px;width:7px;height:1px;background:rgba(200,147,90,.4)}',
    '.dfx-gauge .dfx-tick.big{width:13px;background:rgba(200,147,90,.7)}',
    '.dfx-gauge .dfx-mark{position:absolute;right:0;width:13px;height:13px;margin-top:-6px;border:1px solid #daa76a;border-radius:50%;box-shadow:0 0 14px rgba(218,167,106,.55)}',
    '.dfx-gauge .dfx-mark::after{content:"";position:absolute;inset:3px;border-radius:50%;background:#daa76a}',
    '.dfx-gauge .dfx-read{position:absolute;right:22px;white-space:nowrap;margin-top:-7px;font-size:10px;letter-spacing:2px;color:#daa76a;text-align:right}',
    '.dfx-gauge .dfx-read small{display:block;font-size:8.5px;letter-spacing:2.5px;color:#9b958b;margin-top:3px}',
    '@media(max-width:900px){.dfx-gauge{right:3px;height:34vh;width:12px}.dfx-gauge .dfx-read,.dfx-gauge .dfx-tick{display:none}.dfx-gauge .dfx-rail{right:5px}.dfx-gauge .dfx-mark{width:11px;height:11px;margin-top:-5px}}',
    '@media print{.dfx-gauge,.dfx-water{display:none}}',

    '.dfx-water{position:fixed;inset:0;z-index:0;pointer-events:none;mix-blend-mode:screen;opacity:.9;transition:opacity .2s linear}',
    '.dfx-hub .page-header,.dfx-hub .section,.dfx-hub footer{position:relative;z-index:1}',

    '.dfx-hub .page-header{min-height:min(78vh,760px);display:flex;flex-direction:column;justify-content:center}',
    '.dfx-cue{display:inline-flex;align-items:center;gap:14px;margin-top:48px;font-family:var(--font-mono,monospace);font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#c8935a;text-decoration:none}',
    '.dfx-cue i{display:block;width:1px;height:44px;background:linear-gradient(to bottom,transparent,#c8935a);position:relative;overflow:hidden}',
    '.dfx-cue i::after{content:"";position:absolute;left:-2px;top:-12px;width:5px;height:12px;background:#daa76a;border-radius:3px;animation:dfxDrop 2.2s cubic-bezier(.65,0,.35,1) infinite}',
    '@keyframes dfxDrop{to{top:48px}}',

    '.dfx-hub .de-row{position:relative;overflow:hidden;isolation:isolate}',
    '.dfx-hub .de-row::before{content:"";position:absolute;inset:0;z-index:-1;opacity:0;transition:opacity .5s;background:radial-gradient(420px circle at var(--mx,50%) var(--my,50%),rgba(218,167,106,.13),transparent 65%)}',
    '.dfx-hub .de-row:hover::before,.dfx-hub .de-row:focus-visible::before{opacity:1}',
    '.dfx-depth{display:block;margin-top:8px;font-family:var(--font-mono,monospace);font-size:9px;letter-spacing:2px;color:#9b958b}',
    '.dfx-ping{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border:1px solid #daa76a;border-radius:50%;pointer-events:none;z-index:-1;animation:dfxPing 1.3s cubic-bezier(.16,1,.3,1) forwards}',
    '@keyframes dfxPing{from{transform:scale(1);opacity:.9}to{transform:scale(34);opacity:0}}',

    '.dfx-next{position:relative;z-index:1;max-width:1000px;margin:40px auto 90px;padding:0 48px}',
    '.dfx-next a{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:32px;align-items:center;padding:38px 40px;border:1px solid rgba(200,147,90,.28);text-decoration:none;color:inherit;position:relative;overflow:hidden;background:linear-gradient(180deg,rgba(200,147,90,.04),rgba(200,147,90,0))}',
    '.dfx-next a::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#daa76a,transparent);transform:scaleX(0);transition:transform .8s cubic-bezier(.16,1,.3,1)}',
    '.dfx-next a:hover::after,.dfx-next a:focus-visible::after{transform:scaleX(1)}',
    '.dfx-next .dfx-n-depth{font-family:var(--font-mono,monospace);font-size:10px;letter-spacing:2.5px;text-transform:uppercase;color:#c8935a;line-height:1.9}',
    '.dfx-next .dfx-n-depth b{display:block;font-family:var(--font-display,"Cormorant Garamond",serif);font-size:2.4rem;font-weight:300;letter-spacing:0;text-transform:none;color:#f5f1e9;line-height:1}',
    '.dfx-next .dfx-n-k{display:block;font-family:var(--font-mono,monospace);font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#9b958b;margin-bottom:8px}',
    '.dfx-next .dfx-n-name{display:block;font-family:var(--font-display,"Cormorant Garamond",serif);font-size:clamp(1.6rem,2.6vw,2.2rem);color:#eae4d8;line-height:1.15}',
    '.dfx-next .dfx-n-line{display:block;font-size:14.5px;font-weight:300;color:#b4ada2;margin-top:8px;line-height:1.7}',
    '.dfx-next .dfx-n-go{font-size:1.6rem;color:#c8935a;transition:transform .5s cubic-bezier(.16,1,.3,1)}',
    '.dfx-next a:hover .dfx-n-go{transform:translateY(6px)}',
    '.dfx-next a:hover .dfx-n-name{color:#daa76a}',
    '@media(max-width:700px){.dfx-next{padding:0 20px}.dfx-next a{grid-template-columns:minmax(0,1fr);gap:16px;padding:28px 24px}.dfx-next .dfx-n-go{display:none}}',
    '@media(prefers-reduced-motion:reduce){.dfx-cue i::after,.dfx-ping{animation:none;display:none}.dfx-next a::after,.dfx-next .dfx-n-go{transition:none}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ── depth gauge ────────────────────────────────────────── */
  var gauge = document.createElement('div');
  gauge.className = 'dfx-gauge';
  gauge.setAttribute('aria-hidden', 'true');
  var ticks = '<span class="dfx-rail"></span>';
  for (var t = 0; t <= 20; t++) ticks += '<span class="dfx-tick' + (t % 5 === 0 ? ' big' : '') + '" style="top:' + (t * 5) + '%"></span>';
  gauge.innerHTML = ticks + '<span class="dfx-mark"></span><span class="dfx-read"><span class="dfx-m">' + top + ' m</span><small>' + dive.name.replace(/^The /, '').toUpperCase() + '</small></span>';
  document.body.appendChild(gauge);
  var mark = gauge.querySelector('.dfx-mark');
  var read = gauge.querySelector('.dfx-read');
  var readM = gauge.querySelector('.dfx-m');

  /* ── light through water (hub only) ─────────────────────── */
  var water = null, wctx = null, W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2);
  var px = 0.5, py = 0.3, tx = 0.5, ty = 0.3;
  if (here === 0) {
    document.documentElement.classList.add('dfx-hub');
    water = document.createElement('canvas');
    water.className = 'dfx-water';
    water.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(water, document.body.firstChild);
    wctx = water.getContext('2d');
    var size = function () {
      W = window.innerWidth; H = window.innerHeight;
      water.width = Math.round(W * DPR); water.height = Math.round(H * DPR);
      wctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    };
    size();
    window.addEventListener('resize', size);
    if (FINE) window.addEventListener('pointermove', function (e) { tx = e.clientX / W; ty = e.clientY / H; }, { passive: true });

    /* the descend cue under the hub's header */
    var header = document.querySelector('.page-header');
    if (header) {
      var cue = document.createElement('a');
      cue.className = 'dfx-cue';
      cue.href = '#dfx-dive';
      cue.innerHTML = '<i></i><span>Descend</span>';
      header.appendChild(cue);
      var firstRow = document.querySelector('.de-rows');
      if (firstRow) firstRow.id = 'dfx-dive';
    }

    /* depth labels and pointer light on the rows */
    var rows = document.querySelectorAll('.de-row');
    rows.forEach(function (row) {
      var href = row.getAttribute('href') || '';
      var match = DIVES.filter(function (d) { return d.key !== 'deep-end' && href.indexOf(d.key) > -1; })[0];
      var sub = row.querySelector('.de-sub');
      if (sub) {
        var tag = document.createElement('span');
        tag.className = 'dfx-depth';
        tag.textContent = match ? 'Depth ' + match.depth + ' m' : 'Depth 900 m \u00b7 alone';
        sub.parentNode.appendChild(tag);
      }
      row.addEventListener('pointermove', function (e) {
        var r = row.getBoundingClientRect();
        row.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        row.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
      if (!REDUCED) {
        row.addEventListener('pointerenter', function (e) {
          var r = row.getBoundingClientRect();
          var p = document.createElement('span');
          p.className = 'dfx-ping';
          p.style.left = (e.clientX - r.left) + 'px';
          p.style.top = (e.clientY - r.top) + 'px';
          row.appendChild(p);
          setTimeout(function () { p.remove(); }, 1400);
        });
      }
    });
  }

  /* caustic light: a few soft, slowly bending bands from the surface */
  function drawWater(time, fade) {
    if (!wctx) return;
    wctx.clearRect(0, 0, W, H);
    if (fade <= 0.01) return;
    px += (tx - px) * 0.04; py += (ty - py) * 0.04;
    var t = time * 0.00018;
    var lean = (px - 0.5) * W * 0.35;
    var bands = 7;
    for (var i = 0; i < bands; i++) {
      var phase = i * 1.7;
      var x0 = W * (i + 0.5) / bands + Math.sin(t * 2 + phase) * 60;
      var spread = 40 + 30 * Math.sin(t * 3 + phase * 1.3);
      var g = wctx.createLinearGradient(0, 0, 0, H * 0.95);
      var a = (0.05 + 0.035 * Math.sin(t * 4 + phase)) * fade;
      g.addColorStop(0, 'rgba(218,167,106,' + (a * 1.6).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(200,147,90,' + a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(200,147,90,0)');
      wctx.fillStyle = g;
      wctx.beginPath();
      wctx.moveTo(x0 - spread, 0);
      wctx.lineTo(x0 + spread, 0);
      wctx.lineTo(x0 + lean + spread * 2.4, H * 0.95);
      wctx.lineTo(x0 + lean - spread * 2.4, H * 0.95);
      wctx.closePath();
      wctx.fill();
    }
    /* ripple net at the surface */
    wctx.strokeStyle = 'rgba(218,167,106,' + (0.09 * fade).toFixed(3) + ')';
    wctx.lineWidth = 1;
    for (var k = 0; k < 4; k++) {
      wctx.beginPath();
      for (var x = 0; x <= W; x += 14) {
        var y = 26 + k * 18 + Math.sin(x * 0.012 + t * 9 + k) * 6 + Math.sin(x * 0.031 - t * 6 + k * 2) * 3;
        if (x === 0) wctx.moveTo(x, y); else wctx.lineTo(x, y);
      }
      wctx.stroke();
    }
  }

  /* ── scroll → depth ─────────────────────────────────────── */
  var last = -1;
  function progress() {
    var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return Math.min(1, Math.max(0, window.scrollY / max));
  }
  function update(time) {
    var p = progress();
    if (p !== last) {
      last = p;
      mark.style.top = (p * 100) + '%';
      read.style.top = (p * 100) + '%';
      readM.textContent = Math.round(top + (dive.depth - top) * p) + ' m';
    }
    if (water) {
      var fade = Math.max(0, 1 - window.scrollY / (window.innerHeight * 1.4));
      water.style.opacity = (0.9 * fade).toFixed(3);
      if (!REDUCED) drawWater(time || 0, fade);
    }
  }
  if (REDUCED) {
    window.addEventListener('scroll', function () { update(0); }, { passive: true });
    update(0);
    if (water) drawWater(0, 1);
  } else {
    var loop = function (time) { update(time); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  /* ── next dive ──────────────────────────────────────────── */
  var next = DIVES[(here + 1) % DIVES.length];
  var back = here === DIVES.length - 1;
  var foot = document.querySelector('footer');
  if (foot) {
    var box = document.createElement('section');
    box.className = 'dfx-next';
    box.setAttribute('aria-label', back ? 'Back to the surface' : 'The next dive');
    box.innerHTML = '<a href="' + next.href + '">' +
      '<span class="dfx-n-depth">' + (back ? 'Surface' : 'Next') + '<b>' + (back ? '0 m' : next.depth + ' m') + '</b></span>' +
      '<span><span class="dfx-n-k">' + (back ? 'You reached the bottom' : 'Go deeper') + '</span>' +
      '<span class="dfx-n-name">' + (back ? 'Back to The Deep End' : next.name) + '</span>' +
      '<span class="dfx-n-line">' + (back ? 'Every page down here, in one place.' : next.line) + '</span></span>' +
      '<span class="dfx-n-go" aria-hidden="true">' + (back ? '\u2191' : '\u2193') + '</span></a>';
    foot.parentNode.insertBefore(box, foot);
  }
})();
