const router = require('express').Router();
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');

const { requireAuth, optionalAuth, requireAdmin } = require('../middleware/auth');
const auth = require('../controllers/authController');
const products = require('../controllers/productController');
const cart = require('../controllers/cartController');
const engage = require('../controllers/engagementController');
const orders = require('../controllers/orderController');
const admin = require('../controllers/adminController');
const payments = require('../controllers/paymentController');

// Image uploads for the admin product form
// Kept in memory first, then saved to Supabase Storage or the local uploads folder (config/storage.js)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(png|jpe?g|webp|avif)$/.test(file.mimetype)),
});

// Slows down password guessing: 20 attempts per 15 minutes per IP
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many attempts. Please wait a few minutes and try again.' } });

router.get('/health', (req, res) => res.json({ success: true, status: 'ok' }));

// Auth
router.post('/auth/register', authLimiter, auth.register);
router.post('/auth/login', authLimiter, auth.login);
router.get('/auth/me', requireAuth, auth.me);
router.put('/auth/me', requireAuth, auth.updateMe);
router.put('/auth/password', requireAuth, auth.changePassword);

// Products (public read, admin write)
router.get('/products', optionalAuth, products.list);
router.get('/products/meta', products.meta);
router.post('/products/upload', requireAuth, requireAdmin, upload.single('image'), products.upload);
router.get('/products/:slug', optionalAuth, products.get);
router.post('/products', requireAuth, requireAdmin, products.create);
router.put('/products/:id', requireAuth, requireAdmin, products.update);
router.delete('/products/:id', requireAuth, requireAdmin, products.remove);

// Reviews
router.put('/products/:productId/reviews', requireAuth, engage.saveReview);
router.delete('/reviews/:id', requireAuth, engage.deleteReview);

// Cart
router.get('/cart', requireAuth, cart.get);
router.post('/cart', requireAuth, cart.add);
router.post('/cart/merge', requireAuth, cart.merge);
router.patch('/cart/:id', requireAuth, cart.update);
router.delete('/cart/:id', requireAuth, cart.remove);
router.delete('/cart', requireAuth, cart.clear);

// Wishlist
router.get('/wishlist', requireAuth, engage.wishlist);
router.post('/wishlist/:productId', requireAuth, engage.addToWishlist);
router.delete('/wishlist/:productId', requireAuth, engage.removeFromWishlist);

// Orders
router.get('/orders/config', orders.config);
router.get('/orders/mine', requireAuth, orders.mine);
router.post('/orders', requireAuth, orders.create);
router.get('/orders', requireAuth, requireAdmin, orders.adminList);
router.get('/orders/:orderNumber', requireAuth, orders.get);
router.post('/orders/:orderNumber/cancel', requireAuth, orders.cancel);
router.patch('/orders/:orderNumber', requireAuth, requireAdmin, orders.adminUpdate);

// Online payment (JazzCash)
router.post('/payments/jazzcash/:orderNumber/start', requireAuth, payments.start);
router.post('/payments/jazzcash/return', payments.jazzcashReturn);
router.post('/payments/:orderNumber/start', requireAuth, payments.start);
router.get('/payments/safepay/return/:orderNumber', payments.safepayReturn);
router.post('/payments/safepay/return/:orderNumber', payments.safepayReturn);
router.post('/payments/safepay/:orderNumber/verify', requireAuth, payments.safepayVerify);

// Admin
router.get('/admin/stats', requireAuth, requireAdmin, admin.stats);
router.get('/admin/customers', requireAuth, requireAdmin, admin.customers);

module.exports = router;
