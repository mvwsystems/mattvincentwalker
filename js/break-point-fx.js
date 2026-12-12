/* ═══════════════════════════════════════════════════════════════
   break-point-fx.js — presentation layer for /break-point/

   Loaded as a classic script AFTER the page's inline script. It wraps
   the page's own functions (renderPart, pickScenario, pickLikert,
   renderVerdict) and only ever READS their state (scen, ground, the
   verdict object). It never writes state, never touches scoring,
   sessionStorage, the form or the network. If this file fails to
   load, the page behaves exactly as it did without it.

     hud      — fixed instrument: four unlabelled signal traces that
                swell as scenarios are answered, seven level bars for
                the ground statements, per-answer progress
     answers  — selected state, aria-pressed, move on to the next one
     verdict  — three-ring locator (which loop the pattern breaks),
                the four channels named at last, architecture link
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (typeof renderPart !== 'function' || typeof renderVerdict !== 'function' ||
      typeof pickScenario !== 'function' || typeof pickLikert !== 'function') return;

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const LETTERS = ['A', 'B', 'C', 'D'];
  const N_SCEN = SCENARIOS.length, N_GROUND = GROUND_Q.length, TOTAL = N_SCEN + N_GROUND;
  const pad = (n) => String(n).padStart(2, '0');

  /* from /architecture: which loop each pattern breaks */
  const LOOPS = { RUNNER: [3], FIXER: [2], FADER: [2, 3], FIGHTER: [1] };
  const ROMAN = ['', 'I', 'II', 'III'];
  const LOOP_NAME = ['', 'State', 'Structural', 'Consequence'];
  const LOOP_RATE = ['', 'Fast', 'Mid', 'Slow'];

  const counts = () => { const c = { A: 0, B: 0, C: 0, D: 0 }; scen.forEach((l) => { if (l) c[l]++; }); return c; };
  const answered = () => scen.filter((v) => v !== null).length + ground.filter((v) => v !== null).length;

  /* ── 1. THE INSTRUMENT ─────────────────────────────────────── */
  const hud = document.createElement('div');
  hud.className = 'bpx-hud';
  hud.hidden = true;
  hud.innerHTML =
    '<div class="bpx-ticks" aria-hidden="true">' +
      Array.from({ length: TOTAL }, (_, i) => `<i${i === N_SCEN ? ' class="gap"' : ''}></i>`).join('') +
    '</div>' +
    '<div class="bpx-hud-row">' +
      '<span class="bpx-status"><i class="bpx-dot"></i><span class="bpx-part"></span></span>' +
      '<canvas class="bpx-trace" aria-hidden="true"></canvas>' +
      '<span class="bpx-levels" aria-hidden="true" hidden>' + '<i></i>'.repeat(N_GROUND) + '</span>' +
      `<span class="bpx-count"><b>00</b><span class="bpx-of"> / ${TOTAL}</span></span>` +
      '<span class="bpx-sr" role="status" aria-live="polite"></span>' +
    '</div>';
  document.body.appendChild(hud);
  const ticks = $$('.bpx-ticks i', hud), levels = $$('.bpx-levels i', hud);
  const cv = $('.bpx-trace', hud), ctx = cv.getContext('2d');
  const elPart = $('.bpx-part', hud), elCount = $('.bpx-count b', hud), elSr = $('.bpx-sr', hud), elLevels = $('.bpx-levels', hud);

  /* The traces are overlaid and unlabelled, and which trace carries which
     answer letter is shuffled per visit, so the readout shows that something
     is building without telling him what. Names arrive with the verdict. */
  const perm = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
  const CH = [
    { col: '218,167,106', f: 0.021, s: 1.9, ph: 0.0 },
    { col: '200,147,90',  f: 0.034, s: -1.3, ph: 1.7 },
    { col: '234,228,216', f: 0.049, s: 2.6, ph: 3.1 },
    { col: '138,106,62',  f: 0.015, s: -0.8, ph: 4.4 }
  ];
  const amp = [0, 0, 0, 0], kick = [0, 0, 0, 0];
  let raf = 0, t0 = 0, cw = 0, chh = 0, hold = 0;

  function fit() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = Math.max(1, Math.round(r.width)); chh = Math.max(1, Math.round(r.height));
    cv.width = cw * dpr; cv.height = chh * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function draw(t) {
    const c = counts(), mid = chh / 2, room = chh / 2 - 2;
    ctx.clearRect(0, 0, cw, chh);
    ctx.strokeStyle = 'rgba(234,228,216,0.07)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, Math.round(mid) + 0.5); ctx.lineTo(cw, Math.round(mid) + 0.5); ctx.stroke();
    for (let k = 0; k < 4; k++) {
      const ch = CH[perm[k]];
      const want = 0.07 + 0.93 * Math.sqrt(c[LETTERS[k]] / N_SCEN);
      amp[k] = REDUCED ? want : amp[k] + (want - amp[k]) * 0.07;
      kick[k] *= 0.93;
      const a = Math.min(1, amp[k] + kick[k] * 0.3) * room;
      ctx.strokeStyle = `rgba(${ch.col},${(0.66 + 0.34 * kick[k]) * (hold ? 0.6 : 1)})`;
      ctx.lineWidth = 1.15 + kick[k] * 0.8;
      ctx.beginPath();
      for (let x = 0; x <= cw; x += 2) {
        const edge = Math.min(1, x / 26, (cw - x) / 26);
        const y = mid + Math.sin(x * ch.f + t * ch.s + ch.ph) * a * edge * (0.78 + 0.22 * Math.sin(x * 0.011 - t * 0.6 + ch.ph));
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
  function loop(now) {
    raf = 0;
    if (hud.hidden || document.hidden) return;
    if (!t0) t0 = now;
    draw((now - t0) / 1000);
    raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (hud.hidden) return; if (REDUCED) draw(1.3); else if (!raf) raf = requestAnimationFrame(loop); };
  window.addEventListener('resize', () => { if (!hud.hidden) { fit(); wake(); } });
  document.addEventListener('visibilitychange', wake);

  function sync() {
    const n = answered();
    elCount.textContent = pad(n);
    elSr.textContent = `${n} of ${TOTAL} answered`;
    ticks.forEach((el, i) => el.classList.toggle('on', i < N_SCEN ? scen[i] !== null : ground[i - N_SCEN] !== null));
    levels.forEach((el, i) => { el.style.height = (ground[i] ? ground[i] * 20 : 6) + '%'; el.classList.toggle('on', ground[i] !== null); });
    const fill = document.getElementById('progress-fill');
    if (fill) fill.style.width = Math.max(3, (n / TOTAL) * 100) + '%';
    wake();
  }
  function showHud(n) {
    hud.hidden = false;
    hold = n === 2 ? 1 : 0;
    elPart.innerHTML = n === 1 ? 'Part I<span class="bpx-wide"> &middot; Under Pressure</span>' : 'Part II<span class="bpx-wide"> &middot; The Ground</span>';
    elLevels.hidden = n !== 2;
    fit(); sync();
  }

  /* ── 2. ANSWERING ──────────────────────────────────────────── */
  function mark(block, sel) {
    if (!block) return;
    const btns = $$(sel, block);
    btns.forEach((b) => b.setAttribute('aria-pressed', b.classList.contains('selected') ? 'true' : 'false'));
    block.classList.toggle('is-done', btns.some((b) => b.classList.contains('selected')));
  }
  function moveOn(block, byKeyboard) {
    const all = $$('.scenario-block, .question-block', $('#quiz-container'));
    const next = all.slice(all.indexOf(block) + 1).find((b) => !b.classList.contains('is-done'));
    const stillOpen = all.some((b) => !b.classList.contains('is-done'));
    const target = next || (stillOpen ? null : $('#quiz-container .quiz-nav'));
    if (!target) return;
    const focusEl = byKeyboard ? $('button', target) : null;
    if (REDUCED) { if (focusEl) focusEl.focus(); return; }
    setTimeout(() => {
      const tall = target.getBoundingClientRect().height > window.innerHeight - 190;
      target.scrollIntoView({ behavior: 'smooth', block: tall ? 'start' : 'center' });
      if (focusEl) focusEl.focus({ preventScroll: true });
    }, 340);
  }
  const fromKeyboard = () => { const e = window.event; return !!(e && e.type === 'click' && e.detail === 0); };

  const _pickScenario = window.pickScenario;
  window.pickScenario = function (card) {
    const si = +card.dataset.si, first = scen[si] === null, kb = fromKeyboard();
    _pickScenario.apply(this, arguments);
    const block = document.getElementById('sb-' + si);
    mark(block, '.option-card');
    kick[LETTERS.indexOf(card.dataset.l)] = 1;
    sync();
    if (first) moveOn(block, kb);
  };

  const _pickLikert = window.pickLikert;
  window.pickLikert = function (btn) {
    const qi = +btn.dataset.qi, first = ground[qi] === null, kb = fromKeyboard();
    _pickLikert.apply(this, arguments);
    const block = document.getElementById('qb-' + qi);
    mark(block, '.scale-btn');
    sync();
    if (first) moveOn(block, kb);
  };

  const _renderPart = window.renderPart;
  window.renderPart = function (n) {
    _renderPart.apply(this, arguments);
    const c = document.getElementById('quiz-container');
    $$('.scenario-block', c).forEach((b) => { b.setAttribute('role', 'group'); mark(b, '.option-card'); });
    $$('.question-block', c).forEach((b) => { b.setAttribute('role', 'group'); mark(b, '.scale-btn'); });
    c.classList.remove('bpx-enter'); void c.offsetWidth; c.classList.add('bpx-enter');
    const title = $('.part-title', c);
    if (title) { title.setAttribute('tabindex', '-1'); title.focus({ preventScroll: true }); }
    showHud(n);
  };

  /* ── 3. THE VERDICT ────────────────────────────────────────── */
  function ringsSvg(loops) {
    const R = [0, 17, 32, 47];
    let s = '<svg viewBox="-56 -56 112 112" aria-hidden="true" focusable="false">';
    for (let k = 1; k <= 3; k++) {
      const circ = 2 * Math.PI * R[k];
      s += `<g class="bpx-ring-g" style="--i:${k}">`;
      if (loops.includes(k)) {
        s += `<circle class="pm-ring was" r="${R[k]}"/>` +
             `<circle class="pm-ring brk" r="${R[k]}" stroke-dasharray="${(circ * 0.8).toFixed(1)} ${(circ * 0.2).toFixed(1)}" style="--d:${k * 0.37}s"/>`;
      } else {
        s += `<circle class="pm-ring" r="${R[k]}"/><g class="pm-orb" style="--t:${[0, 3.5, 8, 17][k]}s"><circle cx="${R[k]}" r="2.4"/></g>`;
      }
      s += '</g>';
    }
    return s + '<circle class="pm-core" r="3"/></svg>';
  }

  const _renderVerdict = window.renderVerdict;
  window.renderVerdict = function (d) {
    _renderVerdict.apply(this, arguments);
    hud.hidden = true;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    try { enhanceVerdict(d); } catch (e) { /* the plain verdict is already on screen */ }
  };

  function enhanceVerdict(d) {
    const wrap = document.getElementById('verdict-wrap'), line = $('.verdict-line', wrap);
    if (!wrap || !line || !PATTERNS[d.primaryPattern]) return;
    const loops = LOOPS[d.primaryPattern] || [];
    const slug = d.primaryPattern.toLowerCase();
    const c = counts();
    const brokenText = `Loop ${loops.map((k) => ROMAN[k]).join(' + ')} broken`;

    const panel = document.createElement('div');
    panel.className = 'bpx-panel';
    panel.innerHTML =
      `<div class="bpx-panel-head"><span class="bpx-panel-title">${PATTERNS[d.primaryPattern].name} &middot; ${brokenText}</span></div>` +
      '<div class="bpx-locator">' +
        `<div class="bpx-rings">${ringsSvg(loops)}</div>` +
        '<div class="bpx-loc-body">' +
          '<ul class="bpx-loops">' +
            [1, 2, 3].map((k) => {
              const b = loops.includes(k);
              return `<li class="${b ? 'brk' : ''}" style="--i:${k}"><span class="bl-num">Loop ${ROMAN[k]}</span>` +
                `<span class="bl-name">${LOOP_NAME[k]} <em>${LOOP_RATE[k]}</em></span>` +
                `<span class="bl-state">${b ? 'Broken' : 'Holding'}</span></li>`;
            }).join('') +
          '</ul>' +
          `<a class="bpx-arch" href="../architecture.html?pattern=${slug}" target="_blank" rel="noopener">See it in the architecture</a>` +
        '</div>' +
      '</div>' +
      '<div class="bpx-readout">' +
        `<p class="bpx-readout-label">Your ${N_SCEN} answers, by pattern</p>` +
        '<ul class="bpx-channels">' +
          LETTERS.map((l, i) => {
            const key = PATTERN_OF[l];
            const cls = key === d.primaryPattern ? 'is-primary' : key === d.secondaryPattern ? 'is-second' : '';
            return `<li class="${cls}" style="--i:${i}"><span class="bc-name">${PATTERNS[key].name.replace(/^The /, '')}</span>` +
              `<span class="bc-bar"><i style="--w:${(c[l] / N_SCEN) * 100}%"></i></span>` +
              `<span class="bc-n">${c[l]}<span class="bpx-of">/${N_SCEN}</span></span></li>`;
          }).join('') +
        '</ul>' +
      '</div>';
    line.insertAdjacentElement('afterend', panel);

    line.setAttribute('tabindex', '-1');
    line.focus({ preventScroll: true });
    if (!REDUCED) wrap.classList.add('bpx-reveal');
  }
})();
