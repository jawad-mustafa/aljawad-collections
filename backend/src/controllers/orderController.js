const { Op } = require('sequelize');
const { sequelize, Order, OrderItem, CartItem, Variant, Product, User } = require('../models');
const shop = require('../config/shop');
const { ApiError, notFound, validate, PHONE_PK } = require('../utils/http');
const jazzcash = require('../config/jazzcash');
const safepay = require('../config/safepay');

const GIFT_WRAP_FEE = 300;

function shippingFor(subtotal) {
  return subtotal >= shop.freeShippingOver ? 0 : shop.shippingFee;
}

function newOrderNumber() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `AJC-${ymd}-${Math.floor(1000 + Math.random() * 9000)}`;
}

const orderInclude = [{ model: OrderItem, as: 'items', include: [{ model: Product, as: 'product', attributes: ['slug'] }] }];

// GET /api/orders/config -> what the checkout page needs to show
exports.config = async (req, res) => {
  res.json({
    success: true,
    data: {
      shippingFee: shop.shippingFee,
      freeShippingOver: shop.freeShippingOver,
      giftWrapFee: GIFT_WRAP_FEE,
      paymentMethods: [
        { id: 'cod', label: 'Cash on delivery', description: 'Pay in cash when your parcel arrives.' },
        ...(safepay.isConfigured()
          ? [{ id: 'safepay', label: 'Pay by debit or credit card', description: 'You will go to Safepay’s secure page to pay by card, then come back here.', online: true, sandbox: safepay.isSandbox() }]
          : []),
        ...(jazzcash.isConfigured()
          ? [{ id: 'jazzcash_online', label: 'Pay online: card or JazzCash wallet', description: 'You will go to JazzCash’s secure page to pay, then come back here.', online: true, sandbox: jazzcash.isSandbox() }]
          : []),
        { id: 'jazzcash', label: 'JazzCash transfer', description: 'Send the total to our JazzCash account, then enter the transaction ID.', account: shop.payment.jazzcash, accountTitle: shop.payment.accountTitle },
        { id: 'easypaisa', label: 'Easypaisa transfer', description: 'Send the total to our Easypaisa account, then enter the transaction ID.', account: shop.payment.easypaisa, accountTitle: shop.payment.accountTitle },
      ],
    },
  });
};

// POST /api/orders  -> places an order from the user's cart
exports.create = async (req, res) => {
  const data = validate(req.body, {
    fullName: { required: true, min: 3, max: 80, label: 'Full name' },
    phone: { required: true, pattern: PHONE_PK, msg: 'Enter a mobile number like 0300-1234567' },
    email: { required: true, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, msg: 'Enter a valid email address' },
    address: { required: true, min: 10, max: 250, msg: 'Enter your full address (house, street, area)' },
    city: { required: true, min: 2, max: 60, label: 'City' },
    postalCode: { pattern: /^\d{5}$/, msg: 'Postal code must be 5 digits' },
    notes: { max: 300, label: 'Notes' },
    giftWrap: { type: 'bool' },
    paymentMethod: { required: true, oneOf: shop.paymentMethods, label: 'Payment method' },
    transactionId: { min: 6, max: 40, pattern: /^[A-Za-z0-9-]+$/, msg: 'Enter the transaction ID from your payment SMS' },
  });
  if (shop.onlineMethods.includes(data.paymentMethod)) {
    const ready = data.paymentMethod === 'safepay' ? safepay.isConfigured() : jazzcash.isConfigured();
    if (!ready) throw new ApiError(400, 'Online payment is not available right now. Choose another method.');
    delete data.transactionId;
  } else if (data.paymentMethod !== 'cod' && !data.transactionId) {
    throw new ApiError(400, 'Enter the transaction ID from your payment SMS', [{ field: 'transactionId', message: 'Required for JazzCash and Easypaisa' }]);
  }

  const order = await sequelize.transaction(async (t) => {
    const cart = await CartItem.findAll({
      where: { userId: req.user.id },
      include: [{ model: Variant, as: 'variant', include: [{ model: Product, as: 'product' }] }],
      transaction: t,
    });
    if (cart.length === 0) throw new ApiError(400, 'Your cart is empty');

    // Check stock for every line before taking anything
    for (const line of cart) {
      const v = line.variant;
      if (!v?.product?.active) throw new ApiError(409, 'An item in your cart is no longer available. Please review your cart.');
      if (line.quantity > v.stock) {
        throw new ApiError(409, v.stock === 0 ? `${v.product.name} ${v.ml} ml just sold out` : `Only ${v.stock} left of ${v.product.name} ${v.ml} ml`);
      }
    }

    // Prices always come from the database, never from the browser
    const subtotal = cart.reduce((sum, l) => sum + l.variant.price * l.quantity, 0);
    const shippingFee = shippingFor(subtotal);
    const giftWrapFee = data.giftWrap ? GIFT_WRAP_FEE : 0;
    const now = new Date().toISOString();

    const created = await Order.create(
      {
        ...data,
        userId: req.user.id,
        orderNumber: newOrderNumber(),
        paymentStatus: ['cod', ...shop.onlineMethods].includes(data.paymentMethod) ? 'unpaid' : 'awaiting_verification',
        subtotal,
        shippingFee,
        giftWrapFee,
        total: subtotal + shippingFee + giftWrapFee,
        statusHistory: [{ status: 'pending', at: now, note: '' }],
      },
      { transaction: t }
    );

    await OrderItem.bulkCreate(
      cart.map((l) => ({
        orderId: created.id,
        productId: l.variant.product.id,
        variantId: l.variant.id,
        name: l.variant.product.name,
        ml: l.variant.ml,
        price: l.variant.price,
        quantity: l.quantity,
        image: l.variant.product.image,
      })),
      { transaction: t }
    );

    for (const l of cart) await l.variant.decrement('stock', { by: l.quantity, transaction: t });
    await CartItem.destroy({ where: { userId: req.user.id }, transaction: t });
    return created;
  });

  // Online payment: hand back where the browser goes to pay (Safepay URL or a signed JazzCash form).
  // If the gateway is down the order still exists, and the order page offers "Pay now" to retry.
  let payment = null;
  if (shop.onlineMethods.includes(order.paymentMethod)) {
    payment = await require('./paymentController').startPayment(order).catch((err) => {
      console.error('Could not start payment for', order.orderNumber, err.message);
      return null;
    });
  }
  const full = await Order.findByPk(order.id, { include: orderInclude });
  res.status(201).json({ success: true, data: full, ...(payment && { payment }) });
};

// GET /api/orders/mine
exports.mine = async (req, res) => {
  const orders = await Order.findAll({ where: { userId: req.user.id }, include: orderInclude, order: [['createdAt', 'DESC']] });
  res.json({ success: true, data: orders });
};

// GET /api/orders/:orderNumber  (owner or admin)
exports.get = async (req, res) => {
  const order = await Order.findOne({
    where: { orderNumber: req.params.orderNumber },
    include: [...orderInclude, { model: User, as: 'user', attributes: ['id', 'name', 'email'] }],
  });
  if (!order || (order.userId !== req.user.id && req.user.role !== 'admin')) throw notFound('Order not found');
  res.json({ success: true, data: order });
};

async function setStatus(order, status, note, t) {
  // Cancelling puts the stock back
  if (status === 'cancelled' && order.status !== 'cancelled') {
    const items = await OrderItem.findAll({ where: { orderId: order.id }, transaction: t });
    for (const i of items) {
      if (i.variantId) await Variant.increment('stock', { by: i.quantity, where: { id: i.variantId }, transaction: t });
    }
  }
  const history = [...(order.statusHistory || []), { status, at: new Date().toISOString(), note }];
  const extra = status === 'delivered' && order.paymentMethod === 'cod' ? { paymentStatus: 'paid' } : {};
  await order.update({ status, statusHistory: history, ...extra }, { transaction: t });
}

// POST /api/orders/:orderNumber/cancel  (customer, only while pending)
exports.cancel = async (req, res) => {
  const order = await Order.findOne({ where: { orderNumber: req.params.orderNumber, userId: req.user.id } });
  if (!order) throw notFound('Order not found');
  if (order.status !== 'pending') throw new ApiError(400, `This order is already ${order.status} and can't be cancelled online. Please contact us.`);
  await sequelize.transaction((t) => setStatus(order, 'cancelled', 'Cancelled by customer', t));
  res.json({ success: true, data: await Order.findByPk(order.id, { include: orderInclude }) });
};

// ---------- Admin ----------

// GET /api/orders?status=&search=&page=&limit=
exports.adminList = async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const { status, search, payment } = req.query;
  const where = {
    ...(status && { status }),
    ...(payment && { paymentMethod: payment }),
    ...(search && { [Op.or]: ['orderNumber', 'fullName', 'phone', 'email', 'city'].map((f) => ({ [f]: { [sequelize.likeOp()]: `%${search}%` } })) }),
  };
  const { rows, count } = await Order.findAndCountAll({
    where,
    include: [{ model: OrderItem, as: 'items', attributes: ['name', 'ml', 'quantity'] }],
    order: [['createdAt', 'DESC']],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });
  res.json({ success: true, data: rows, pagination: { page, limit, totalItems: count, totalPages: Math.max(1, Math.ceil(count / limit)) } });
};

// PATCH /api/orders/:orderNumber  { status?, paymentStatus?, note? }
exports.adminUpdate = async (req, res) => {
  const order = await Order.findOne({ where: { orderNumber: req.params.orderNumber } });
  if (!order) throw notFound('Order not found');
  const data = validate(req.body, {
    status: { oneOf: shop.orderStatuses, label: 'Status' },
    paymentStatus: { oneOf: ['unpaid', 'awaiting_verification', 'paid'], label: 'Payment status' },
    note: { max: 200 },
  });
  if (order.status === 'cancelled' && data.status && data.status !== 'cancelled') {
    throw new ApiError(400, 'A cancelled order cannot be reopened. Ask the customer to order again.');
  }
  await sequelize.transaction(async (t) => {
    if (data.status && data.status !== order.status) await setStatus(order, data.status, data.note || '', t);
    if (data.paymentStatus) await order.update({ paymentStatus: data.paymentStatus }, { transaction: t });
  });
  res.json({ success: true, data: await Order.findByPk(order.id, { include: orderInclude }) });
};
