const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');
const routes = require('./routes');
const { notFoundRoute, errorHandler } = require('./middleware/errors');
const { UPLOAD_DIR } = require('./config/storage');

const app = express();

// Behind Render/Railway's proxy: needed so rate limiting sees the real visitor IP
app.set('trust proxy', 1);

// CLIENT_URL can list several origins separated by commas (e.g. the Vercel URL and localhost)
const origins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((o) => o.trim());
app.use(cors({ origin: origins }));
app.use(compression()); // gzip JSON responses: smaller downloads, faster pages
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '50kb' })); // JazzCash posts its result as a form
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

// Product data is public and changes rarely, so browsers and CDNs may keep it for a short time.
// Logged-in requests (they may include admin-only or personal data) are revalidated every time
// with the ETag, which costs a tiny 304 reply instead of the full list.
app.use('/api/products', (req, res, next) => {
  if (req.method === 'GET') {
    res.set('Cache-Control', req.headers.authorization ? 'private, no-cache' : 'public, max-age=60, stale-while-revalidate=600');
  }
  next();
});

// Uploaded product images (used only when Supabase Storage is not configured)
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true }));

app.use('/api', routes);
app.use(notFoundRoute);
app.use(errorHandler);

module.exports = app;
