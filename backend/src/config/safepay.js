/**
 * Safepay hosted checkout (card payments), using Safepay's official library @sfpy/node-core.
 *
 * 1. Our server creates a payment session (a "tracker") for the order total, with our secret key.
 * 2. It gets a short-lived checkout token and builds the Safepay checkout URL.
 * 3. The customer pays on Safepay's page and is sent back to our return URL with ?tracker=...
 * 4. We do NOT trust the browser: our server asks Safepay, with the secret key, whether that
 *    tracker was paid, and only then marks the order paid.
 */
const Safepay = require('@sfpy/node-core');

const cfg = () => ({
  apiKey: (process.env.SAFEPAY_API_KEY || '').trim(), // public "API key" (merchant_api_key)
  secretKey: (process.env.SAFEPAY_SECRET_KEY || '').trim(), // "Secret key", server only
  sandbox: process.env.SAFEPAY_MODE !== 'live',
});

const isConfigured = () => {
  const c = cfg();
  return Boolean(c.apiKey && c.secretKey);
};
const isSandbox = () => cfg().sandbox;
// SAFEPAY_HOST is only for automated tests against a fake server; leave it empty
const host = () => process.env.SAFEPAY_HOST || (cfg().sandbox ? 'https://sandbox.api.getsafepay.com' : 'https://api.getsafepay.com');

function client() {
  return new Safepay(cfg().secretKey, { authType: 'secret', host: host(), timeout: 20000 });
}

/** Creates a payment session for the order and returns { url, tracker } */
async function createCheckout(order, { redirectUrl, cancelUrl }) {
  const sp = client();
  const session = await sp.payments.session.setup({
    merchant_api_key: cfg().apiKey,
    intent: 'CYBERSOURCE', // card payments
    mode: 'payment',
    currency: 'PKR',
    amount: Math.round(order.total * 100), // lowest unit (paisa)
    metadata: { source: 'hosted', order_id: order.orderNumber },
  });
  const tracker = session?.data?.tracker?.token;
  if (!tracker) throw new Error('Safepay did not return a payment session');

  const passport = await sp.client.passport.create();
  const tbt = typeof passport?.data === 'string' ? passport.data : passport?.data?.token;
  if (!tbt) throw new Error('Safepay did not return a checkout token');

  const url = sp.checkout.createCheckoutUrl({
    env: cfg().sandbox ? 'sandbox' : 'production',
    tracker,
    tbt,
    source: 'hosted',
    redirect_url: redirectUrl,
    cancel_url: cancelUrl,
  });
  return { url, tracker };
}

/** Asks Safepay (server to server) for the state of a payment session */
async function fetchStatus(tracker) {
  const res = await client().reporter.payments.fetch(tracker);
  const d = res?.data || {};
  const t = d.tracker || d;
  const state = String(t.state || d.state || '').toUpperCase();
  const status = String(d.status || t.status || '').toLowerCase();
  const paid = state === 'TRACKER_ENDED' || ['paid', 'succeeded', 'success', 'completed'].includes(status);
  const reference = d.reference || t.reference || d.payment?.reference || null;
  return { paid, state: state || status || 'UNKNOWN', reference, raw: d };
}

/** Readable message from a Safepay library error */
const errorMessage = (err) => err?.message || err?.data?.message || 'Safepay request failed';

module.exports = { isConfigured, isSandbox, createCheckout, fetchStatus, errorMessage, host };
