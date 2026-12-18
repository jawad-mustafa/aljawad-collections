import axios from 'axios';

export const TOKEN_KEY = 'ajc_token';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', timeout: 15000 });

// Attach the login token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Return the JSON body directly; turn failures into { message, status, fields }
api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const body = err.response?.data;
    const status = err.response?.status;
    if (status === 401 && localStorage.getItem(TOKEN_KEY)) {
      window.dispatchEvent(new Event('ajc:logout'));
    }
    const message =
      body?.message ||
      (err.code === 'ECONNABORTED' ? 'The server took too long to respond. Try again.' : null) ||
      (err.response ? `Request failed (${status})` : 'Cannot reach the server. Check that the backend is running.');
    const fields = Array.isArray(body?.details) ? Object.fromEntries(body.details.map((d) => [d.field, d.message])) : {};
    return Promise.reject({ message, status, fields });
  }
);

// The full list of perfumes is small and changes rarely. It is kept:
// - in memory for 1 minute (no repeat requests while moving between pages)
// - in localStorage for 24 hours, so a returning visitor sees the shop at once while a fresh
//   copy loads quietly in the background (stale-while-revalidate)
const STORE_KEY = 'ajc_products_v1';
const FRESH_MS = 60 * 1000;
const KEEP_MS = 24 * 60 * 60 * 1000;
let allCache = null;

function readStore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    return saved && Date.now() - saved.at < KEEP_MS ? saved : null;
  } catch {
    return null;
  }
}

function fetchAll() {
  const promise = api.get('/products', { params: { sort: 'featured' } }).then((r) => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ at: Date.now(), data: r.data })); } catch { /* storage full */ }
    return r.data;
  });
  allCache = { at: Date.now(), promise: promise.catch((e) => { allCache = null; throw e; }) };
  return allCache.promise;
}

/** Call after the admin changes a product or a review changes a rating */
export function clearProductCache() {
  allCache = null;
  try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
}

const afterChange = (p) => p.then((r) => { clearProductCache(); return r; });

export const products = {
  list: (params) => api.get('/products', { params }),
  all: () => {
    if (allCache && Date.now() - allCache.at < FRESH_MS) return allCache.promise;
    const saved = readStore();
    if (saved) {
      allCache = { at: saved.at, promise: Promise.resolve(saved.data) };
      if (Date.now() - saved.at > FRESH_MS) fetchAll().catch(() => {}); // refresh for next time
      return Promise.resolve(saved.data);
    }
    return fetchAll();
  },
  meta: () => api.get('/products/meta'),
  get: (slug) => api.get(`/products/${slug}`),
  create: (data) => afterChange(api.post('/products', data)),
  update: (id, data) => afterChange(api.put(`/products/${id}`, data)),
  remove: (id) => afterChange(api.delete(`/products/${id}`)),
  upload: (file) => {
    const form = new FormData();
    form.append('image', file);
    return api.post('/products/upload', form);
  },
  saveReview: (productId, data) => afterChange(api.put(`/products/${productId}/reviews`, data)),
  deleteReview: (id) => afterChange(api.delete(`/reviews/${id}`)),
};

export const auth = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  me: () => api.get('/auth/me'),
  update: (data) => api.put('/auth/me', data),
  changePassword: (data) => api.put('/auth/password', data),
};

export const cartApi = {
  get: () => api.get('/cart'),
  add: (variantId, quantity) => api.post('/cart', { variantId, quantity }),
  update: (id, quantity) => api.patch(`/cart/${id}`, { quantity }),
  remove: (id) => api.delete(`/cart/${id}`),
  merge: (items) => api.post('/cart/merge', { items }),
};

export const wishlistApi = {
  list: () => api.get('/wishlist'),
  add: (productId) => api.post(`/wishlist/${productId}`),
  remove: (productId) => api.delete(`/wishlist/${productId}`),
};

export const orders = {
  config: () => api.get('/orders/config'),
  create: (data) => api.post('/orders', data),
  mine: () => api.get('/orders/mine'),
  get: (no) => api.get(`/orders/${no}`),
  cancel: (no) => api.post(`/orders/${no}/cancel`),
  adminList: (params) => api.get('/orders', { params }),
  adminUpdate: (no, data) => api.patch(`/orders/${no}`, data),
};

export const payments = {
  /** A fresh online payment for an unpaid order (Safepay or JazzCash, whichever the order uses) */
  start: (orderNumber) => api.post(`/payments/${orderNumber}/start`),
  startJazzCash: (orderNumber) => api.post(`/payments/jazzcash/${orderNumber}/start`),
  /** Asks the server to check a Safepay payment again */
  verifySafepay: (orderNumber) => api.post(`/payments/safepay/${orderNumber}/verify`),
};

/**
 * Sends the browser to the payment page.
 * Safepay gives a plain URL; JazzCash needs our signed fields posted as a form.
 */
export function goToPayment({ url, fields }) {
  if (!fields) {
    window.location.assign(url);
    return;
  }
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = url;
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value ?? '';
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

export const admin = {
  stats: () => api.get('/admin/stats'),
  customers: () => api.get('/admin/customers'),
};

export default api;
