const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const { orderStatuses, paymentMethods } = require('../config/shop');

// ---------------- User ----------------
const User = sequelize.define(
  'User',
  {
    name: { type: DataTypes.STRING(80), allowNull: false, validate: { len: { args: [2, 80], msg: 'Name must be 2 to 80 characters' } } },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: { msg: 'An account with this email already exists' },
      validate: { isEmail: { msg: 'Enter a valid email address' } },
      set(v) { this.setDataValue('email', String(v || '').trim().toLowerCase()); },
    },
    phone: { type: DataTypes.STRING(20) },
    passwordHash: { type: DataTypes.STRING, allowNull: false },
    role: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'customer', validate: { isIn: [['customer', 'admin']] } },
  },
  {
    tableName: 'users',
    defaultScope: { attributes: { exclude: ['passwordHash'] } },
    scopes: { withPassword: { attributes: { include: ['passwordHash'] } } },
  }
);

// ---------------- Product ----------------
const Product = sequelize.define(
  'Product',
  {
    name: { type: DataTypes.STRING(80), allowNull: false, validate: { notEmpty: { msg: 'Name is required' } } },
    slug: { type: DataTypes.STRING(90), allowNull: false, unique: { msg: 'Slug must be unique' } },
    tagline: { type: DataTypes.STRING(160) },
    description: { type: DataTypes.TEXT },
    family: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'Oriental' }, // Woody, Floral, Musky, Amber, Smoky
    mood: { type: DataTypes.STRING(40) }, // Evening, Daytime, Fresh, Warm...
    gender: { type: DataTypes.STRING(12), defaultValue: 'Unisex' },
    profile: { type: DataTypes.STRING(200) }, // comma list shown as the scent profile, e.g. 'Rose, Saffron, Oud'
    badge: { type: DataTypes.STRING(40) }, // e.g. 'Most premium article'
    inspiredBy: { type: DataTypes.STRING(60) },
    notesTop: { type: DataTypes.STRING(200) },
    notesHeart: { type: DataTypes.STRING(200) },
    notesBase: { type: DataTypes.STRING(200) },
    longevity: { type: DataTypes.INTEGER, defaultValue: 4, validate: { min: 1, max: 5 } }, // 1-5
    sillage: { type: DataTypes.INTEGER, defaultValue: 3, validate: { min: 1, max: 5 } }, // 1-5
    image: { type: DataTypes.STRING(500) }, // bottle image URL, e.g. /products/fleurea.jpg or /uploads/...
    poster: { type: DataTypes.STRING(500) }, // campaign poster URL
    accent: { type: DataTypes.STRING(9), defaultValue: '#6B0F1A' }, // colour used for this scent's scene
    featured: { type: DataTypes.BOOLEAN, defaultValue: false },
    active: { type: DataTypes.BOOLEAN, defaultValue: true },
    sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
  },
  { tableName: 'products' }
);

// Each product comes in sizes (30 ml, 50 ml, 100 ml) with their own price and stock
const Variant = sequelize.define(
  'Variant',
  {
    ml: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
    price: { type: DataTypes.INTEGER, allowNull: false, validate: { min: { args: [0], msg: 'Price cannot be negative' } } }, // whole rupees
    compareAtPrice: { type: DataTypes.INTEGER }, // old price, for showing a discount
    stock: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  },
  { tableName: 'variants' }
);

// ---------------- Cart, wishlist, reviews ----------------
const CartItem = sequelize.define(
  'CartItem',
  { quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, validate: { min: 1, max: 20 } } },
  { tableName: 'cart_items', indexes: [{ unique: true, fields: ['userId', 'variantId'] }] }
);

const WishlistItem = sequelize.define('WishlistItem', {}, { tableName: 'wishlist_items', indexes: [{ unique: true, fields: ['userId', 'productId'] }] });

const Review = sequelize.define(
  'Review',
  {
    rating: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1, max: 5 } },
    title: { type: DataTypes.STRING(100) },
    comment: { type: DataTypes.TEXT, validate: { len: { args: [0, 1000], msg: 'Review is too long' } } },
  },
  { tableName: 'reviews', indexes: [{ unique: true, fields: ['userId', 'productId'] }] }
);

// ---------------- Orders ----------------
const Order = sequelize.define(
  'Order',
  {
    orderNumber: { type: DataTypes.STRING(20), allowNull: false, unique: true },
    status: { type: DataTypes.STRING(12), allowNull: false, defaultValue: 'pending', validate: { isIn: [orderStatuses] } },
    paymentMethod: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [paymentMethods] } },
    paymentStatus: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'unpaid' }, // unpaid | awaiting_verification | paid
    transactionId: { type: DataTypes.STRING(40) },
        paymentRef: { type: DataTypes.STRING(100) }, // latest online attempt: JazzCash pp_TxnRefNo or Safepay tracker (42 chars)
    paymentMessage: { type: DataTypes.STRING(200) }, // last message from the payment gateway
    fullName: { type: DataTypes.STRING(80), allowNull: false },
    phone: { type: DataTypes.STRING(20), allowNull: false },
    email: { type: DataTypes.STRING(150), allowNull: false },
    address: { type: DataTypes.STRING(250), allowNull: false },
    city: { type: DataTypes.STRING(60), allowNull: false },
    postalCode: { type: DataTypes.STRING(10) },
    notes: { type: DataTypes.STRING(300) },
    giftWrap: { type: DataTypes.BOOLEAN, defaultValue: false },
    subtotal: { type: DataTypes.INTEGER, allowNull: false },
    shippingFee: { type: DataTypes.INTEGER, allowNull: false },
    giftWrapFee: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    total: { type: DataTypes.INTEGER, allowNull: false },
    statusHistory: { type: DataTypes.JSON, defaultValue: [] }, // [{status, at, note}]
  },
  { tableName: 'orders', indexes: [{ fields: ['paymentRef'] }, { fields: ['userId'] }, { fields: ['status'] }] }
);

// Order lines copy name/size/price so old orders stay correct if a product changes later
const OrderItem = sequelize.define(
  'OrderItem',
  {
    name: { type: DataTypes.STRING(80), allowNull: false },
    ml: { type: DataTypes.INTEGER, allowNull: false },
    price: { type: DataTypes.INTEGER, allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    image: { type: DataTypes.STRING(500) },
  },
  { tableName: 'order_items' }
);

// ---------------- Relationships ----------------
Product.hasMany(Variant, { as: 'variants', foreignKey: 'productId', onDelete: 'CASCADE' });
Variant.belongsTo(Product, { as: 'product', foreignKey: 'productId' });

User.hasMany(CartItem, { as: 'cartItems', foreignKey: 'userId', onDelete: 'CASCADE' });
CartItem.belongsTo(User, { foreignKey: 'userId' });
CartItem.belongsTo(Variant, { as: 'variant', foreignKey: 'variantId', onDelete: 'CASCADE' });

User.belongsToMany(Product, { through: WishlistItem, as: 'wishlist', foreignKey: 'userId', otherKey: 'productId' });
Product.belongsToMany(User, { through: WishlistItem, as: 'wishedBy', foreignKey: 'productId', otherKey: 'userId' });
WishlistItem.belongsTo(Product, { as: 'product', foreignKey: 'productId' });

User.hasMany(Review, { as: 'reviews', foreignKey: 'userId', onDelete: 'CASCADE' });
Review.belongsTo(User, { as: 'user', foreignKey: 'userId' });
Product.hasMany(Review, { as: 'reviews', foreignKey: 'productId', onDelete: 'CASCADE' });
Review.belongsTo(Product, { as: 'product', foreignKey: 'productId' });

User.hasMany(Order, { as: 'orders', foreignKey: 'userId' });
Order.belongsTo(User, { as: 'user', foreignKey: 'userId' });
Order.hasMany(OrderItem, { as: 'items', foreignKey: 'orderId', onDelete: 'CASCADE' });
OrderItem.belongsTo(Order, { foreignKey: 'orderId' });
OrderItem.belongsTo(Product, { as: 'product', foreignKey: 'productId' });
OrderItem.belongsTo(Variant, { as: 'variant', foreignKey: 'variantId' });

module.exports = { sequelize, User, Product, Variant, CartItem, WishlistItem, Review, Order, OrderItem };
