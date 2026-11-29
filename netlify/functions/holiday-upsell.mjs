// POST /.netlify/functions/holiday-upsell   { pi, cs, nonce }
// The one-click "Yes, add it" on the thank-you page. Charges the card saved at checkout
// as a separate PaymentIntent for the add-on. The buyer is on the page and clicked, so the
// charge is on-session; if their bank wants to verify, the page finishes it with Stripe.js
// (handleNextAction) and calls this again to collect the downloads.
//
// Order of checks: the order's client secret (proves this is the buyer), then any add-on
// already linked to the order (never charge twice), then the offer rules in upsellOffer().
import { json, stripe, getIntent, isOrder, isRefunded, entitlements, upsellOffer, downloadLinks, sendReceiptOnce, UPSELL, UPSELL_TAG } from '../lib/holiday.mjs';

const done = async (up) => {
  try { await sendReceiptOnce(up); } catch (e) { console.error('upsell receipt failed:', e.message); }
  return json(200, { ok: true, status: 'succeeded', downloads: downloadLinks(up) });
};

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { ok: false });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { ok: false }); }
  const piId = String(body.pi || '');
  const cs = String(body.cs || '');
  const nonce = /^[A-Za-z0-9]{8,40}$/.test(String(body.nonce || '')) ? String(body.nonce) : '';
  if (!/^pi_[A-Za-z0-9]+$/.test(piId) || !cs) return json(400, { ok: false });

  let pi;
  try { pi = await getIntent(piId); } catch { return json(404, { ok: false }); }
  if (pi.client_secret !== cs || !isOrder(pi)) return json(404, { ok: false });

  // An add-on already linked to this order: report it instead of charging again.
  if (pi.metadata?.upsell_pi) {
    let prev = null;
    try { prev = await getIntent(pi.metadata.upsell_pi); } catch (e) { console.error('upsell lookup failed:', e.message); return json(502, { ok: false, status: 'error' }); }
    if (prev.status === 'succeeded') {
      if (isRefunded(prev) || !entitlements(prev).length) return json(200, { ok: true, status: 'unavailable' });
      return done(prev);
    }
    if (prev.status === 'processing') return json(200, { ok: true, status: 'processing' });
    if (prev.status === 'requires_action') return json(200, { ok: true, status: 'requires_action', clientSecret: prev.client_secret });
    // Declined or failed verification: tidy it up and allow a fresh attempt below.
    if (prev.status !== 'canceled') await stripe('POST', `payment_intents/${prev.id}/cancel`).catch(() => {});
  }

  const offer = upsellOffer(pi);
  if (!offer.available) return json(200, { ok: true, status: 'unavailable' });

  const email = pi.metadata?.email || pi.receipt_email || '';
  let up;
  try {
    up = await stripe('POST', 'payment_intents', {
      amount: UPSELL.amount,
      currency: 'usd',
      customer: pi.customer,
      payment_method: pi.payment_method,
      payment_method_types: ['card'],
      confirm: 'true',
      receipt_email: email || undefined,
      description: `${UPSELL.name} (one-click add-on)`,
      metadata: { product: UPSELL_TAG, upsell: UPSELL.id, parent: pi.id, name: pi.metadata?.name || '', email },
    }, { idempotencyKey: nonce ? `holiday-upsell-${pi.id}-${nonce}` : undefined });
  } catch (e) {
    // A decline still creates the intent; link it so the order shows it was tried.
    const failed = e.stripe?.payment_intent;
    if (failed?.id) await stripe('POST', `payment_intents/${pi.id}`, { metadata: { upsell_pi: failed.id } }).catch(() => {});
    if (e.stripe?.type === 'card_error') {
      console.log('upsell declined', pi.id, e.stripe.decline_code || e.stripe.code);
      return json(200, { ok: true, status: 'declined' });
    }
    console.error('upsell charge failed:', e.message);
    return json(502, { ok: false, status: 'error' });
  }

  try {
    await stripe('POST', `payment_intents/${pi.id}`, { metadata: { upsell_pi: up.id } });
  } catch (e) {
    console.error('could not link upsell to order', pi.id, up.id, e.message);
  }

  if (up.status === 'succeeded') return done(up);
  if (up.status === 'requires_action') return json(200, { ok: true, status: 'requires_action', clientSecret: up.client_secret });
  if (up.status === 'processing') return json(200, { ok: true, status: 'processing' });
  return json(200, { ok: true, status: 'declined' });
};
