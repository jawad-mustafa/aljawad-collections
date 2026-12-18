# Al Jawad Collections: perfume e-commerce website

Full Stack Development semester project. An online shop for the five Al Jawad Collections perfumes, with a React frontend and a Node.js/Express backend.

| Part | Technology |
|---|---|
| Frontend | React 19 (Vite), React Router, Axios, Context API for login, cart, wishlist and messages |
| Backend | Node.js, Express 5, REST API |
| Database | Sequelize ORM: SQLite locally (no setup), PostgreSQL on Supabase when deployed |
| Login | JWT tokens, passwords hashed with bcrypt, login attempts rate-limited |
| Uploads | Multer; images saved to Supabase Storage online, or the local `uploads` folder |
| Payments | Cash on delivery, JazzCash hosted checkout (card or wallet, signed with HMAC-SHA256), manual JazzCash/Easypaisa transfer |
| Hosting | Vercel (frontend), Render (backend), Supabase (database + images). See **DEPLOYMENT.md** |

---

## How to run it

You need Node.js 18 or newer. Use **two terminals** and keep both open.

**Terminal 1: backend**
```bash
cd backend
npm install
copy .env.example .env      # Mac/Linux: cp .env.example .env
npm run seed                # creates the database with the 5 perfumes (run once)
npm run dev                 # API on http://localhost:5000/api
```

**Terminal 2: frontend**
```bash
cd frontend
npm install
npm run dev                 # website on http://localhost:5173
```

Open **http://localhost:5173**.

### Demo accounts (created by `npm run seed`)

| Role | Email | Password |
|---|---|---|
| Admin | admin@aljawad.pk | Admin@123 |
| Customer | customer@aljawad.pk | Customer@123 |

Logging in as the admin opens the admin dashboard at `/admin`. Running `npm run seed` again resets the whole database.

---

## Features

**Shop**
- Campaign poster slider on the home page using the brand's own posters
- "The Five": the perfumes are shown one at a time on a stage instead of a plain grid. Choosing a bottle changes the glow colour, name, scent profile, notes and price.
- Collection page with editorial rows, filters (for him, for her, unisex), note search (e.g. "saffron") and sorting by price, rating or name
- Product page with bottle and poster views, top, heart and base notes, longevity and projection meters, stock status and quantity, a "Good to know" FAQ, the rest of the collection, and a slim "Add to bag" bar that appears while scrolling
- "Find your scent" quiz: 3 questions that recommend a perfume from the database
- Wishlist and star reviews (one review per customer per perfume, "Verified buyer" label once their order is delivered)

**Cart and checkout**
- Slide-in bag that confirms what was added, shows a free-delivery progress bar, suggests the perfume that gets you closest to free delivery, and lets you change quantity or remove items
- Guests can fill a bag without an account. It is kept in the browser and merged into their account when they log in or sign up.
- Checkout with delivery details validated in the browser and again on the server (Pakistani mobile format, address, city, postal code)
- Payment by:
  - **Cash on delivery**
  - **Pay online (JazzCash hosted checkout):** the customer is sent to JazzCash's secure page to pay by wallet or debit/credit card. JazzCash sends the result back to the backend, which checks the secure hash and amount, then marks the order paid and confirmed automatically. If the payment fails or is cancelled, the order page shows the reason and a "Pay now" button to try again.
  - **JazzCash or Easypaisa transfer:** the account number is shown with a copy button and the customer enters the transaction ID; the admin verifies it.
- Optional gift wrap (Rs 300). Free delivery over Rs 5,000, otherwise Rs 250 (set in `.env`).
- Prices and stock always come from the database, never from the browser. Stock is reduced in a database transaction when an order is placed and returned if the order is cancelled.
- Checkout steps indicator, address kept if the customer leaves checkout and comes back
- Order confirmation page with order number (copy button), WhatsApp help link and a tracking bar: Order placed → Confirmed → On the way → Delivered

**Customer account**
- Sign up, log in, log out, edit profile, change password
- Order history, order details and tracking, cancel while the order is still pending

**Admin dashboard** (`/admin`)
- Overview: revenue, orders, customers, best sellers, low-stock alerts, latest orders
- Orders: search, filter by status, change status (with history), mark payments as verified
- Perfumes: add, edit, hide or delete, with several sizes, prices, old price, stock, notes and image upload
- Customers: list with number of orders and total spent

---

**Speed**
- Pages most visitors don't open (checkout, account, admin, quiz, login) are split into separate files and downloaded only when needed
- Images in WebP (42% smaller than JPG), with sizes set so the page doesn't jump while loading
- Late search results are ignored, so fast typing never shows the wrong list

---

## Running it online

See **DEPLOYMENT.md** for step-by-step setup of Supabase, Render, Vercel and the JazzCash sandbox. The same code runs locally and online; only `.env` changes.

## Project structure

```
aljawad/
├── backend/
│   ├── .env.example
│   ├── uploads/                    # images uploaded from the admin panel
│   └── src/
│       ├── server.js               # connects the database and starts the server
│       ├── app.js                  # Express app, middleware, routes, error handling
│       ├── config/                 # database (SQLite/Postgres), storage (local/Supabase), JazzCash signing, shop settings
│       ├── models/index.js         # all Sequelize models and their relationships
│       ├── middleware/             # auth (JWT, admin check), central error handler
│       ├── controllers/            # auth, products, cart, wishlist/reviews, orders, payments, admin
│       ├── routes/index.js         # every API endpoint in one place
│       ├── utils/http.js           # validation helper and error class
│       └── seed/seed.js            # the 5 perfumes, admin and demo customer
└── frontend/
    ├── public/
    │   ├── brand/                  # logo (maroon and white versions) and brand banner
    │   ├── products/               # bottle images cut from the posters
    │   └── posters/                # full campaign posters
    └── src/
        ├── api/client.js           # Axios client and one function per endpoint
        ├── context/                # AuthContext, CartContext, WishlistContext, ToastContext
        ├── components/             # Layout, CartDrawer, FiveStage, PosterCarousel, QtyStepper…
        ├── pages/                  # Home, Collection, Product, Quiz, Checkout, Order, Account, Auth
        ├── pages/admin/Admin.jsx   # dashboard, orders, product form, customers
        └── styles.css
```

## Database

| Table | Purpose | Relationships |
|---|---|---|
| users | customers and admins (role) | has many orders, cart items, reviews |
| products | name, tagline, notes, profile, images, gender, family | has many variants and reviews |
| variants | size (ml), price, old price, stock | belongs to product |
| cart_items | a user's bag | belongs to user and variant |
| wishlist_items | saved perfumes | links users and products (many-to-many) |
| reviews | rating, title, comment | belongs to user and product (one per pair) |
| orders | delivery details, payment method and status, JazzCash reference, totals, status history | belongs to user, has many order items |
| order_items | copy of name, size and price at the time of order | belongs to order |

## Main API endpoints

| Method | Endpoint | Who |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | everyone |
| GET, PUT | `/api/auth/me`, PUT `/api/auth/password` | logged in |
| GET | `/api/products?gender=&search=&sort=`, `/api/products/:slug` | everyone |
| POST, PUT, DELETE | `/api/products`, `/api/products/:id`, POST `/api/products/upload` | admin |
| GET, POST, PATCH, DELETE | `/api/cart`, `/api/cart/:id`, POST `/api/cart/merge` | logged in |
| GET, POST, DELETE | `/api/wishlist`, `/api/wishlist/:productId` | logged in |
| PUT, DELETE | `/api/products/:id/reviews`, `/api/reviews/:id` | logged in |
| GET | `/api/orders/config` | everyone |
| POST, GET | `/api/orders`, `/api/orders/mine`, `/api/orders/:orderNumber`, POST `…/cancel` | logged in |
| GET, PATCH | `/api/orders` (list), `/api/orders/:orderNumber` (status) | admin |
| POST | `/api/payments/jazzcash/:orderNumber/start` (new payment attempt) | logged in |
| POST | `/api/payments/jazzcash/return` (JazzCash result, hash-verified) | JazzCash |
| GET | `/api/admin/stats`, `/api/admin/customers` | admin |

Every response has the form `{ success, data }` or `{ success: false, message, details }` with the right status code (400, 401, 403, 404, 409).

## Changing shop details

- **JazzCash / Easypaisa numbers, delivery fee, free-delivery amount, JazzCash online credentials:** `backend/.env`, then restart the backend
- **Perfume names, prices, notes, stock:** the admin panel, or `backend/src/seed/seed.js` followed by `npm run seed`
- **Images:** replace files in `frontend/public/products/` (bottle) and `frontend/public/posters/` (poster) with the same names (WebP), or upload new ones in the admin panel
