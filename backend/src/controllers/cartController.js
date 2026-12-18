const { CartItem, Variant, Product } = require('../models');
const { ApiError, notFound, validate } = require('../utils/http');

const include = [
  {
    model: Variant,
    as: 'variant',
    attributes: ['id', 'ml', 'price', 'compareAtPrice', 'stock'],
    include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'slug', 'image', 'tagline', 'accent', 'active'] }],
  },
];

async function cartResponse(userId) {
  const items = await CartItem.findAll({ where: { userId }, include, order: [['createdAt', 'ASC']] });
  // Drop lines whose product was removed from the shop
  const valid = items.filter((i) => i.variant?.product?.active);
  const lines = valid.map((i) => ({
    id: i.id,
    variantId: i.variantId,
    quantity: i.quantity,
    ml: i.variant.ml,
    price: i.variant.price,
    stock: i.variant.stock,
    lineTotal: i.variant.price * i.quantity,
    product: i.variant.product,
  }));
  return {
    items: lines,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal: lines.reduce((n, l) => n + l.lineTotal, 0),
  };
}

async function loadVariant(variantId) {
  const variant = await Variant.findByPk(variantId, { include: [{ model: Product, as: 'product' }] });
  if (!variant || !variant.product?.active) throw notFound('This size is no longer available');
  return variant;
}

// GET /api/cart
exports.get = async (req, res) => {
  res.json({ success: true, data: await cartResponse(req.user.id) });
};

// POST /api/cart  { variantId, quantity }  -> adds to an existing line if the size is already in the cart
exports.add = async (req, res) => {
  const { variantId, quantity = 1 } = validate(req.body, {
    variantId: { required: true, type: 'int', min: 1, label: 'Size' },
    quantity: { type: 'int', min: 1, max: 20, label: 'Quantity' },
  });
  const variant = await loadVariant(variantId);
  const existing = await CartItem.findOne({ where: { userId: req.user.id, variantId } });
  const newQty = (existing?.quantity || 0) + quantity;
  if (newQty > variant.stock) {
    throw new ApiError(400, variant.stock === 0 ? `${variant.product.name} ${variant.ml} ml is out of stock` : `Only ${variant.stock} left of ${variant.product.name} ${variant.ml} ml`);
  }
  if (newQty > 20) throw new ApiError(400, 'You can add up to 20 of one item');
  if (existing) await existing.update({ quantity: newQty });
  else await CartItem.create({ userId: req.user.id, variantId, quantity });
  res.status(201).json({ success: true, data: await cartResponse(req.user.id) });
};

// PATCH /api/cart/:id  { quantity }
exports.update = async (req, res) => {
  const { quantity } = validate(req.body, { quantity: { required: true, type: 'int', min: 1, max: 20, label: 'Quantity' } });
  const item = await CartItem.findOne({ where: { id: req.params.id, userId: req.user.id }, include });
  if (!item) throw notFound('Cart item not found');
  if (quantity > item.variant.stock) throw new ApiError(400, `Only ${item.variant.stock} left in stock`);
  await item.update({ quantity });
  res.json({ success: true, data: await cartResponse(req.user.id) });
};

// DELETE /api/cart/:id
exports.remove = async (req, res) => {
  const deleted = await CartItem.destroy({ where: { id: req.params.id, userId: req.user.id } });
  if (!deleted) throw notFound('Cart item not found');
  res.json({ success: true, data: await cartResponse(req.user.id) });
};

// DELETE /api/cart
exports.clear = async (req, res) => {
  await CartItem.destroy({ where: { userId: req.user.id } });
  res.json({ success: true, data: await cartResponse(req.user.id) });
};

// POST /api/cart/merge  { items: [{ variantId, quantity }] }
// Called after login: moves what a guest put in their cart into their account cart.
exports.merge = async (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items.slice(0, 50) : [];
  for (const raw of items) {
    const variantId = Number(raw.variantId);
    const qty = Math.max(1, Math.min(20, Number(raw.quantity) || 1));
    const variant = await Variant.findByPk(variantId, { include: [{ model: Product, as: 'product' }] });
    if (!variant || !variant.product?.active || variant.stock === 0) continue;
    const existing = await CartItem.findOne({ where: { userId: req.user.id, variantId } });
    const quantity = Math.min(variant.stock, 20, (existing?.quantity || 0) + qty);
    if (existing) await existing.update({ quantity });
    else await CartItem.create({ userId: req.user.id, variantId, quantity });
  }
  res.json({ success: true, data: await cartResponse(req.user.id) });
};

exports.cartResponse = cartResponse;
