// Wishlist and reviews
const { WishlistItem, Product, Variant, Review, User } = require('../models');
const { notFound, validate } = require('../utils/http');

// GET /api/wishlist
exports.wishlist = async (req, res) => {
  const items = await WishlistItem.findAll({
    where: { userId: req.user.id },
    include: [{ model: Product, as: 'product', where: { active: true }, include: [{ model: Variant, as: 'variants', attributes: ['id', 'ml', 'price', 'stock'] }] }],
    order: [['createdAt', 'DESC']],
  });
  res.json({ success: true, data: items.map((i) => i.product) });
};

// POST /api/wishlist/:productId
exports.addToWishlist = async (req, res) => {
  const product = await Product.findByPk(req.params.productId);
  if (!product || !product.active) throw notFound('Product not found');
  await WishlistItem.findOrCreate({ where: { userId: req.user.id, productId: product.id } });
  res.status(201).json({ success: true, message: `${product.name} saved to your wishlist` });
};

// DELETE /api/wishlist/:productId
exports.removeFromWishlist = async (req, res) => {
  await WishlistItem.destroy({ where: { userId: req.user.id, productId: req.params.productId } });
  res.json({ success: true, message: 'Removed from your wishlist' });
};

// PUT /api/products/:productId/reviews  -> creates or updates the user's own review (one per product)
exports.saveReview = async (req, res) => {
  const product = await Product.findByPk(req.params.productId);
  if (!product || !product.active) throw notFound('Product not found');
  const data = validate(req.body, {
    rating: { required: true, type: 'int', min: 1, max: 5, label: 'Rating' },
    title: { max: 100, label: 'Title' },
    comment: { max: 1000, label: 'Review' },
  });
  const [review, created] = await Review.findOrCreate({ where: { userId: req.user.id, productId: product.id }, defaults: data });
  if (!created) await review.update(data);
  const full = await Review.findByPk(review.id, { include: [{ model: User, as: 'user', attributes: ['id', 'name'] }] });
  res.status(created ? 201 : 200).json({ success: true, data: full });
};

// DELETE /api/reviews/:id  (own review, or any review for admins)
exports.deleteReview = async (req, res) => {
  const where = { id: req.params.id, ...(req.user.role !== 'admin' && { userId: req.user.id }) };
  const deleted = await Review.destroy({ where });
  if (!deleted) throw notFound('Review not found');
  res.json({ success: true, message: 'Review deleted' });
};
