const { Order } = require('../models');
const jazzcash = require('../config/jazzcash');
const safepay = require('../config/safepay');
const { ApiError, notFound } = require('../utils/http');

const frontendUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '');
const backendUrl = () => (process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, '');

/** Paid online: mark the order paid and confirm it */
async function markPaid(order, { reference, message, gateway }) {
  const now = new Date().toISOString();
  const history = [...(order.statusHistory || [])];
  if (order.status === 'pending') history.push({ status: 'confirmed', at: now, note: `Paid online with ${gateway}` });
  await order.update({
    paymentStatus: 'paid',
    status: order.status === 'pending' ? 'confirmed' : order.status,
    transactionId: reference ? String(reference).slice(0, 40) : order.transactionId,
    paymentMessage: message || 'Payment successful',
    statusHistory: history,
  });
}

/**
 * Starts a new online payment attempt for an unpaid order.
 * JazzCash -> { url, fields } (the browser posts a signed form)
 * Safepay  -> { url }         (the browser simply goes to the URL)
 */
async function startPayment(order) {
  if (order.status === 'cancelled') throw new ApiError(400, 'This order was cancelled');
  if (order.paymentStatus === 'paid') throw new ApiError(400, 'This order is already paid');

  if (order.paymentMethod === 'jazzcash_online') {
    if (!jazzcash.isConfigured()) throw new ApiError(503, 'JazzCash online payment is not set up yet. Choose cash on delivery.');
    const payment = jazzcash.buildPayment(order);
    await order.update({ paymentRef: payment.txnRef, paymentMessage: null });
    return { url: payment.url, fields: payment.fields };
  }

  if (order.paymentMethod === 'safepay') {
    if (!safepay.isConfigured()) throw new ApiError(503, 'Card payment is not set up yet. Choose cash on delivery.');
    try {
      const { url, tracker } = await safepay.createCheckout(order, {
        redirectUrl: `${backendUrl()}/api/payments/safepay/return/${order.orderNumber}`,
        cancelUrl: `${frontendUrl()}/orders/${order.orderNumber}?payment=cancelled`,
      });
      await order.update({ paymentRef: tracker, paymentMessage: null });
      return { url };
    } catch (err) {
      console.error('Safepay session failed:', safepay.errorMessage(err));
      throw new ApiError(502, 'Could not start the card payment. Please try again in a moment.');
    }
  }

  throw new ApiError(400, 'This order is not paid online');
}

// POST /api/payments/:orderNumber/start (and the older /payments/jazzcash/:orderNumber/start)
// Logged-in owner gets a fresh payment, e.g. to retry after a failed or cancelled attempt
exports.start = async (req, res) => {
  const order = await Order.findOne({ where: { orderNumber: req.params.orderNumber, userId: req.user.id } });
  if (!order) throw notFound('Order not found');
  res.json({ success: true, data: await startPayment(order) });
};

// POST /api/payments/jazzcash/return  (JazzCash posts here through the customer's browser)
exports.jazzcashReturn = async (req, res) => {
  const body = req.body || {};
  const go = (orderNumber, result) =>
    res.redirect(303, orderNumber ? `${frontendUrl()}/orders/${orderNumber}?payment=${result}` : `${frontendUrl()}/account?payment=${result}`);

  // 1. Only trust results signed with our Integrity Salt
  if (!jazzcash.verify(body)) {
    console.warn('JazzCash return with an invalid secure hash', body.pp_TxnRefNo);
    return go(null, 'invalid');
  }

  // 2. Match the attempt we created, and check the amount was not changed
  const order = await Order.findOne({ where: { paymentRef: body.pp_TxnRefNo } });
  if (!order) return go(null, 'unknown');
  if (String(order.total * 100) !== String(body.pp_Amount)) {
    await order.update({ paymentMessage: 'Amount mismatch, payment not accepted' });
    return go(order.orderNumber, 'failed');
  }

  const code = String(body.pp_ResponseCode || '');
  const message = String(body.pp_ResponseMessage || '').slice(0, 200);

  if (code === '000') {
    await markPaid(order, { reference: body.pp_RetreivalReferenceNo || body.pp_TxnRefNo, message, gateway: 'JazzCash' });
  } else if (code === '124') {
    // Voucher created, customer will pay at a JazzCash shop
    await order.update({ paymentStatus: 'awaiting_verification', paymentMessage: message || 'Waiting for voucher payment' });
  } else {
    await order.update({ paymentMessage: message || `Payment was not completed (code ${code})` });
  }

  go(order.orderNumber, code === '000' ? 'success' : code === '124' ? 'pending' : 'failed');
};

// GET or POST /api/payments/safepay/return/:orderNumber?tracker=track_...
// Safepay sends the customer here after paying. We ask Safepay ourselves whether it was paid.
exports.safepayReturn = async (req, res) => {
  const go = (orderNumber, result) =>
    res.redirect(303, orderNumber ? `${frontendUrl()}/orders/${orderNumber}?payment=${result}` : `${frontendUrl()}/account?payment=${result}`);

  const order = await Order.findOne({ where: { orderNumber: req.params.orderNumber, paymentMethod: 'safepay' } });
  if (!order || !order.paymentRef) return go(null, 'unknown');
  if (order.paymentStatus === 'paid') return go(order.orderNumber, 'success');

  // The tracker in the URL must be the payment session we created for this order
  const tracker = String(req.query.tracker || req.body?.tracker || order.paymentRef);
  if (tracker !== order.paymentRef) return go(order.orderNumber, 'invalid');

  try {
    const status = await safepay.fetchStatus(tracker);
    if (status.paid) {
      await markPaid(order, { reference: status.reference || tracker, message: 'Card payment successful', gateway: 'Safepay' });
      return go(order.orderNumber, 'success');
    }
    await order.update({ paymentMessage: `Payment not completed (${status.state.toLowerCase().replace(/_/g, ' ')})` });
    return go(order.orderNumber, 'failed');
  } catch (err) {
    console.error('Safepay status check failed:', safepay.errorMessage(err));
    await order.update({ paymentMessage: 'Could not confirm the payment with Safepay yet' });
    return go(order.orderNumber, 'pending');
  }
};

// POST /api/payments/safepay/:orderNumber/verify (logged-in owner): checks again, e.g. after "pending"
exports.safepayVerify = async (req, res) => {
  const order = await Order.findOne({ where: { orderNumber: req.params.orderNumber, userId: req.user.id, paymentMethod: 'safepay' } });
  if (!order) throw notFound('Order not found');
  if (order.paymentStatus !== 'paid' && order.paymentRef) {
    const status = await safepay.fetchStatus(order.paymentRef).catch(() => null);
    if (status?.paid) await markPaid(order, { reference: status.reference || order.paymentRef, message: 'Card payment successful', gateway: 'Safepay' });
  }
  res.json({ success: true, data: { paymentStatus: order.paymentStatus, status: order.status } });
};

exports.startPayment = startPayment;
