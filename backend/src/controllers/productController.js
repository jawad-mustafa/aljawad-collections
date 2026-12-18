const { Op } = require('sequelize');
const { sequelize, Product, Variant, Review, User, OrderItem, Order } = require('../models');
const { ApiError, notFound, validate } = require('../utils/http');
const { saveImage } = require('../config/storage');

// Average rating and number of reviews, computed in SQL so lists can be sorted by them
const ratingAttrs = [
  [sequelize.literal('(SELECT ROUND(AVG("rating"), 1) FROM "reviews" WHERE "reviews"."productId" = "Product"."id")'), 'rating'],
  [sequelize.literal('(SELECT COUNT(*) FROM "reviews" WHERE "reviews"."productId" = "Product"."id")'), 'reviewCount'],
];
const minPrice = sequelize.literal('(SELECT MIN("price") FROM "variants" WHERE "variants"."productId" = "Product"."id")');

const SORTS = {
  featured: [['featured', 'DESC'], ['sortOrder', 'ASC']],
  newest: [['createdAt', 'DESC']],
  'price-asc': [[minPrice, 'ASC']],
  'price-desc': [[minPrice, 'DESC']],
  rating: [[sequelize.literal('rating'), 'DESC NULLS LAST']],
  name: [['name', 'ASC']],
};

// Postgres returns AVG/COUNT as strings; make them numbers for the frontend
function withNumbers(p) {
  const json = typeof p.toJSON === 'function' ? p.toJSON() : p;
  return { ...json, rating: json.rating === null ? null : Number(json.rating), reviewCount: Number(json.reviewCount || 0) };
}

const variantInclude = { model: Variant, as: 'variants', attributes: ['id', 'ml', 'price', 'compareAtPrice', 'stock'], separate: true, order: [['ml', 'ASC']] };

// GET /api/products?search=&family=&mood=&gender=&sort=&includeInactive=
exports.list = async (req, res) => {
  const { search, family, mood, gender, sort = 'featured' } = req.query;
  if (!SORTS[sort]) throw new ApiError(400, `Unknown sort "${sort}"`, { allowed: Object.keys(SORTS) });

  const admin = req.user?.role === 'admin' && req.query.includeInactive === 'true';
  const where = {
    ...(!admin && { active: true }),
    ...(family && { family }),
    ...(mood && { mood }),
    ...(gender && { gender }),
    ...(search && {
      [Op.or]: ['name', 'tagline', 'profile', 'notesTop', 'notesHeart', 'notesBase', 'family'].map((f) => ({ [f]: { [sequelize.likeOp()]: `%${search}%` } })),
    }),
  };

  const products = await Product.findAll({
    where,
    attributes: { include: ratingAttrs },
    include: [variantInclude],
    order: [...SORTS[sort], ['id', 'ASC']],
  });
  res.json({ success: true, data: products.map(withNumbers) });
};

// GET /api/products/meta -> filter values for the shop
exports.meta = async (req, res) => {
  const rows = await Product.findAll({ where: { active: true }, attributes: ['family', 'mood'] });
  res.json({
    success: true,
    data: {
      families: [...new Set(rows.map((r) => r.family).filter(Boolean))].sort(),
      moods: [...new Set(rows.map((r) => r.mood).filter(Boolean))].sort(),
      sorts: Object.keys(SORTS),
    },
  });
};

// GET /api/products/:slug  (also accepts a numeric id)
exports.get = async (req, res) => {
  const key = req.params.slug;
  const where = /^\d+$/.test(key) ? { id: Number(key) } : { slug: key };
  const product = await Product.findOne({
    where,
    attributes: { include: ratingAttrs },
    include: [
      variantInclude,
      {
        model: Review,
        as: 'reviews',
        separate: true,
        order: [['createdAt', 'DESC']],
        include: [{ model: User, as: 'user', attributes: ['id', 'name'] }],
      },
    ],
  });
  if (!product || (!product.active && req.user?.role !== 'admin')) throw notFound('This perfume could not be found');

  // Mark reviews from customers who actually received this product
  const buyerIds = new Set(
    (
      await OrderItem.findAll({
        where: { productId: product.id },
        include: [{ model: Order, attributes: ['userId'], where: { status: 'delivered' } }],
        attributes: ['id'],
      })
    ).map((i) => i.Order.userId)
  );
  const data = withNumbers(product);
  data.reviews = data.reviews.map((r) => ({ ...r, verifiedBuyer: buyerIds.has(r.userId) }));
  res.json({ success: true, data });
};

// ---------- Admin ----------
const productRules = {
  name: { required: true, min: 2, max: 80, label: 'Name' },
  tagline: { max: 160 },
  description: { max: 3000 },
  family: { required: true, max: 40, label: 'Family' },
  mood: { max: 40 },
  gender: { oneOf: ['Men', 'Women', 'Unisex'] },
  notesTop: { max: 200 },
  notesHeart: { max: 200 },
  notesBase: { max: 200 },
  longevity: { type: 'int', min: 1, max: 5 },
  sillage: { type: 'int', min: 1, max: 5 },
  image: { max: 300 },
  poster: { max: 300 },
  profile: { max: 200 },
  badge: { max: 40 },
  inspiredBy: { max: 60 },
  accent: { pattern: /^#[0-9a-fA-F]{6}$/, msg: 'Accent must be a colour like #6B0F1A' },
  featured: { type: 'bool' },
  active: { type: 'bool' },
  sortOrder: { type: 'int', min: 0, max: 999 },
};

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

function cleanVariants(list) {
  if (!Array.isArray(list) || list.length === 0) throw new ApiError(400, 'Add at least one size with a price');
  return list.map((v, i) => {
    const c = validate(v, {
      ml: { required: true, type: 'int', min: 1, max: 1000, label: `Size ${i + 1} ml` },
      price: { required: true, type: 'int', min: 0, max: 1000000, label: `Size ${i + 1} price` },
      compareAtPrice: { type: 'int', min: 0, max: 1000000, label: `Size ${i + 1} old price` },
      stock: { required: true, type: 'int', min: 0, max: 100000, label: `Size ${i + 1} stock` },
    });
    return { ...c, id: v.id };
  });
}

// POST /api/products
exports.create = async (req, res) => {
  const data = validate(req.body, productRules);
  const variants = cleanVariants(req.body.variants);
  const product = await sequelize.transaction(async (t) => {
    const p = await Product.create({ ...data, slug: slugify(req.body.slug || data.name) }, { transaction: t });
    await Variant.bulkCreate(variants.map(({ id, ...v }) => ({ ...v, productId: p.id })), { transaction: t });
    return p;
  });
  req.params.slug = String(product.id);
  return exports.get(req, res.status(201));
};

// PUT /api/products/:id
exports.update = async (req, res) => {
  const product = await Product.findByPk(req.params.id);
  if (!product) throw notFound('Product not found');
  const data = validate(req.body, { ...productRules, name: { ...productRules.name, required: false }, family: { ...productRules.family, required: false } });
  await sequelize.transaction(async (t) => {
    await product.update({ ...data, ...(req.body.slug && { slug: slugify(req.body.slug) }) }, { transaction: t });
    if (req.body.variants) {
      const variants = cleanVariants(req.body.variants);
      const keepIds = variants.filter((v) => v.id).map((v) => Number(v.id));
      // Sizes removed in the form are deleted; existing ones updated; new ones created
      await Variant.destroy({ where: { productId: product.id, ...(keepIds.length && { id: { [Op.notIn]: keepIds } }) }, transaction: t });
      for (const { id, ...v } of variants) {
        if (id) await Variant.update(v, { where: { id, productId: product.id }, transaction: t });
        else await Variant.create({ ...v, productId: product.id }, { transaction: t });
      }
    }
  });
  req.params.slug = String(product.id);
  return exports.get(req, res);
};

// DELETE /api/products/:id
// Products that appear in orders are hidden instead of deleted, so order history stays intact.
exports.remove = async (req, res) => {
  const product = await Product.findByPk(req.params.id);
  if (!product) throw notFound('Product not found');
  const ordered = await OrderItem.count({ where: { productId: product.id } });
  if (ordered) {
    await product.update({ active: false });
    return res.json({ success: true, message: `${product.name} has orders, so it was hidden from the shop instead of deleted` });
  }
  await product.destroy();
  res.json({ success: true, message: `${product.name} deleted` });
};

// POST /api/products/upload  (multipart, field "image")
exports.upload = async (req, res) => {
  if (!req.file) throw new ApiError(400, 'Choose a PNG, JPG or WebP image to upload');
  const url = await saveImage(req.file);
  res.status(201).json({ success: true, data: { url } });
};
