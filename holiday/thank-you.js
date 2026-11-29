// Shared by /holiday/thank-you/ and /holiday/thank-you-plus/.
// Stripe returns here with ?payment_intent=…&payment_intent_client_secret=…
// The order is verified server-side before any download link is shown.
// If the order's card can be charged, the one-click add-on (#up) is offered above the downloads.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var STATES = ['loading', 'ok', 'processing', 'failed', 'missing'];
  var lead = document.body.getAttribute('data-lead'); // which download gets "Start here"
  var THUMB = {
    pack: '<div class="dl-thumb"><i>The Ultimate</i><b>Holiday Prompt Pack</b></div>',
    muse: '<div class="dl-thumb berry"><i>Holiday</i><b>Muse Setup</b></div>',
    planner: '<div class="dl-thumb"><i>The Holiday</i><b>Planner Kit</b></div>'
  };
  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/></svg>';

  document.querySelectorAll('.yr').forEach(function (n) { n.textContent = new Date().getFullYear(); });

  function show(state, title, sub) {
    STATES.forEach(function (s) { var el = $('st-' + s); if (el) el.hidden = s !== state; });
    if (title) $('heroTitle').textContent = title;
    if (sub !== undefined) $('heroSub').innerHTML = sub;
  }
  var esc = function (s) { return String(s || '').replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var q = new URLSearchParams(location.search);
  var pi = q.get('payment_intent'), cs = q.get('payment_intent_client_secret');
  if (!pi || !cs) {
    return show('missing', 'Thank you.', 'If you just completed an order, your downloads are on their way to your inbox.');
  }

  var downloads = [];
  function renderDownloads(freshId) {
    var items = downloads.slice().sort(function (a, b) { return (b.id === lead) - (a.id === lead); });
    $('dl').innerHTML = items.map(function (x) {
      var isLead = x.id === lead && items.length > 1 && x.id !== freshId;
      var isFresh = x.id === freshId;
      return '<div class="dl-item' + (isLead ? ' lead' : '') + (isFresh ? ' fresh' : '') + '">' + (THUMB[x.id] || '') +
        '<div>' + (isLead ? '<span class="dl-tag">Start here</span>' : '') + (isFresh ? '<span class="dl-tag new">Just added</span>' : '') +
        '<div class="dl-name">' + esc(x.label) + '</div><div class="dl-sub">' + esc(x.sub) + '</div></div>' +
        '<div class="dl-btns">' + (x.formats || [{ format: 'PDF', url: x.url }]).map(function (f, i) {
          return '<a class="btn' + (i ? ' alt' : '') + '" href="' + esc(f.url) + '">' + ICON + esc(f.format) + '</a>';
        }).join('') + '</div></div>';
    }).join('');
  }

  // ── One-click add-on ──
  var up = $('up');
  var DISMISS = 'holiday-up-no-' + pi;
  var dismissed = function () { try { return sessionStorage.getItem(DISMISS) === '1'; } catch (e) { return false; } };
  function upState(s, msg) {
    up.setAttribute('data-state', s);
    $('upMsg').textContent = msg || '';
    var busy = s === 'charging' || s === 'confirm';
    $('upYes').disabled = busy;
    $('upNo').disabled = busy;
    $('upYesLabel').innerHTML = busy ? 'Adding&hellip;' : s === 'declined' ? 'Try once more &middot; $19' : 'Yes, add it to my order &middot; $19';
  }
  function setupOffer(offer) {
    if (!up || !offer || !offer.available || dismissed()) return;
    $('upCardName').textContent = offer.card || 'card';
    up.hidden = false;
    document.body.classList.add('has-offer');
    var closeOffer = function () { document.body.classList.remove('has-offer'); };

    $('upNo').addEventListener('click', function () {
      try { sessionStorage.setItem(DISMISS, '1'); } catch (e) {}
      up.hidden = true;
      closeOffer();
      $('dlCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    var stripeP = null; // Stripe.js, loaded only if the bank asks to verify
    function loadStripe() {
      if (stripeP) return stripeP;
      stripeP = fetch('/.netlify/functions/holiday-config', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (cfg) {
        return new Promise(function (res, rej) {
          if (window.Stripe) return res(window.Stripe(cfg.publishableKey));
          var s = document.createElement('script');
          s.src = 'https://js.stripe.com/v3/';
          s.onload = function () { res(window.Stripe(cfg.publishableKey)); };
          s.onerror = rej;
          document.head.appendChild(s);
        });
      });
      return stripeP;
    }

    var nonce = null;
    function charge(afterVerify) {
      if (!afterVerify) nonce = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      upState('charging');
      fetch('/.netlify/functions/holiday-upsell', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pi: pi, cs: cs, nonce: nonce })
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (d && d.status === 'succeeded') {
          (d.downloads || []).forEach(function (x) { if (!downloads.some(function (y) { return y.id === x.id; })) downloads.push(x); });
          renderDownloads('planner');
          closeOffer();
          return upState('added');
        }
        if (d && d.status === 'requires_action' && d.clientSecret && !afterVerify) {
          upState('confirm', 'Your bank wants to confirm this. A secure window will open.');
          return loadStripe().then(function (stripe) {
            return stripe.handleNextAction({ clientSecret: d.clientSecret });
          }).then(function (r) {
            if (r && r.error) return upState('declined', 'Your bank did not confirm it, so no charge was made. Your downloads are safe below.');
            charge(true);
          });
        }
        if (d && d.status === 'processing') return upState('confirm', 'Your bank is still processing this. Your receipt will arrive by email.');
        if (d && d.status === 'unavailable') {
          up.hidden = true;
          closeOffer();
          return;
        }
        upState('declined', 'Your bank declined this one. No charge was made. Your downloads are safe below.');
      }).catch(function () {
        upState('declined', 'That did not go through, and no charge was made. Your downloads are safe below.');
      });
    }
    $('upYes').addEventListener('click', function () { if (!$('upYes').disabled) charge(false); });
  }

  var tries = 0;
  function load() {
    fetch('/.netlify/functions/holiday-order?pi=' + encodeURIComponent(pi) + '&cs=' + encodeURIComponent(cs), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) return show('missing', 'Thank you.', 'If you just completed an order, your downloads are on their way to your inbox.');
        // Land on the page that matches what was bought.
        if (d.path && d.path !== location.pathname) return location.replace(d.path + location.search);

        if (d.firstName) document.querySelectorAll('[data-first]').forEach(function (n) { n.textContent = ', ' + d.firstName; });
        document.querySelectorAll('[data-email]').forEach(function (n) { n.textContent = d.email; });

        if (d.status === 'succeeded') {
          downloads = d.downloads || [];
          renderDownloads(null);
          setupOffer(d.offer);
          return show('ok');
        }
        if (d.status === 'processing') {
          show('processing', 'Almost there.', 'Your payment is processing. This page will update, and your downloads will be emailed to <b>' + esc(d.email) + '</b>.');
          if (tries++ < 10) setTimeout(load, 4000);
          return;
        }
        if (d.status === 'refunded') return show('failed', 'This order was refunded.', 'Questions? Write to mvw@mattvincentwalker.com.');
        show('failed', 'Your payment didn’t go through.', 'No charge was made. You can try again with another card.');
      })
      .catch(function () {
        show('missing', 'Thank you.', 'We could not load your order just now, but your downloads are on their way to your inbox.');
      });
  }
  load();
})();
