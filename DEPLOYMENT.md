# Putting Al Jawad Collections online

| Part | Service | Free plan notes |
|---|---|---|
| Database | **Supabase** (PostgreSQL) | 500 MB. A free project **pauses after a week without activity**; resume it from the dashboard before a demo. |
| Product images uploaded in admin | **Supabase Storage** | 1 GB |
| Backend (Node/Express) | **Render** web service | Sleeps after 15 minutes without visitors; the first request then takes about a minute. No shell on the free plan. |
| Frontend (React) | **Vercel** | Static site, fast |
| Online payment | **JazzCash sandbox** | Test payments, no real money |

Total time: about 30–40 minutes the first time.

---

## 1. Put the code on GitHub

1. Create a new **private** repository on GitHub, for example `aljawad-collections`.
2. Upload the whole `aljawad` folder (the `.gitignore` files already keep out `node_modules`, `.env` and the local database).

## 2. Supabase: database and image storage

1. Go to **supabase.com** → New project. Choose the region closest to Pakistan (Mumbai or Singapore) and **save the database password** you set.
2. **Database connection:** click **Connect** at the top of the project → choose **Session pooler** → copy the URI. It looks like
   `postgresql://postgres.abcd1234:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`
   Replace `[YOUR-PASSWORD]` with your database password. This is your `DATABASE_URL`.
   Use the **Session pooler**, not the "Direct connection": Render cannot reach the direct one.
3. **Image storage:** Storage → New bucket → name it `product-images` → turn **Public bucket** on → Create.
4. **API keys:** Project Settings → API. Copy the **Project URL** (`SUPABASE_URL`) and the **service_role** secret key (`SUPABASE_SERVICE_KEY`).
   The service_role key is a full-access password. Only put it in the backend's environment, never in the frontend or on GitHub.

## 3. Create the tables and products (from your own PC)

Render's free plan has no shell, so run the seed once from your computer against Supabase. In `backend/.env` set:

```
DATABASE_URL=postgresql://postgres.abcd1234:yourpassword@aws-0-ap-south-1.pooler.supabase.com:5432/postgres
ADMIN_EMAIL=your-email@example.com
ADMIN_PASSWORD=choose-a-strong-password
```

Then:

```bash
cd backend
npm install
npm run seed
```

You should see "Seeded 5 perfumes". **Only run the seed once.** Running it again deletes every order and account in the online database.

Afterwards, empty `DATABASE_URL` in your local `.env` again if you want to keep developing on the local SQLite file.

## 4. Render: the backend

1. **render.com** → New → **Blueprint** → connect your GitHub repo. Render reads `render.yaml` and creates the `aljawad-api` service.
   (Or New → Web Service, Root directory `backend`, Build `npm install`, Start `npm start`, Instance type Free.)
2. Fill in the environment variables it asks for:

| Key | Value |
|---|---|
| `DATABASE_URL` | the Session pooler URI from step 2 |
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_SERVICE_KEY` | Supabase service_role key |
| `CLIENT_URL` | your Vercel address (fill in after step 5, then redeploy) |
| `BACKEND_URL` | this service's address, e.g. `https://aljawad-api.onrender.com` |
| `JAZZCASH_MERCHANT_ID`, `JAZZCASH_PASSWORD`, `JAZZCASH_INTEGRITY_SALT` | from the JazzCash sandbox portal (step 6). Leave empty to hide online payment. |
| `JAZZCASH_NUMBER`, `EASYPAISA_NUMBER`, `ACCOUNT_TITLE` | already set in `render.yaml` to 0342-9861508 / Jawad Mustafa |

`JWT_SECRET` is generated automatically by the blueprint.

3. Deploy. Open `https://<your-service>.onrender.com/api/health`. It should show `{"success":true,"status":"ok"}`.

## 5. Vercel: the website

1. **vercel.com** → Add New → Project → import the same repo.
2. **Root Directory:** `frontend`. Framework preset: Vite (detected automatically).
3. Environment variable: `VITE_API_URL` = `https://<your-service>.onrender.com/api`
4. Deploy. You get an address like `https://aljawad-collections.vercel.app`.
5. Go back to Render, set `CLIENT_URL` to that address, and redeploy the backend. Without this, the browser blocks the API calls (CORS).

`frontend/vercel.json` already sends every page address to the React app, so refreshing `/perfume/fleurea` works.

## 6. JazzCash sandbox (online card or wallet payments)

1. Register at the **JazzCash Sandbox portal** (sandbox.jazzcash.com.pk) and create a sandbox merchant for **Hosted Checkout / Page Redirection**.
2. Copy **Merchant ID**, **Password** and **Integrity Salt** into Render's environment variables and redeploy.
3. If the portal asks for a **Return URL**, use: `https://<your-service>.onrender.com/api/payments/jazzcash/return`
4. At checkout, "Pay online: card or JazzCash wallet" now appears with a "Test mode" label. Use the test wallet or card numbers listed in the sandbox portal.

**Going live later:** complete merchant verification with JazzCash (a registered business is required), then set `JAZZCASH_MODE=live` and the live credentials. No code changes are needed.

---

## Checking it works

1. Open the Vercel site. The home page should show the five perfumes. If the first load is slow, Render is waking up.
2. Create an account, add to bag, check out with cash on delivery.
3. Log in as the admin (the email and password you used in step 3) → `/admin`. The order should be there.
4. Edit a perfume and upload an image. It should appear, and its address should start with your Supabase URL.
5. If JazzCash is set up: check out with "Pay online". You should return to the order page with "Payment received" and the order marked Paid.

## Common problems

| Problem | Fix |
|---|---|
| Site shows "Cannot reach the server" | Wait a minute (Render waking up), or check `VITE_API_URL` ends in `/api` |
| "Request failed" with CORS errors in the browser console | `CLIENT_URL` on Render must exactly match the Vercel address (no trailing slash) |
| Backend log: `ENETUNREACH` or connection timeout to Supabase | You used the Direct connection string; use the **Session pooler** URI |
| Backend log: password authentication failed | Wrong database password in `DATABASE_URL`, or `[YOUR-PASSWORD]` left in |
| Everything stopped working after a week | Supabase paused the free project: Dashboard → Resume project |
| Image upload says "Supabase failed" | Bucket name must be `product-images` and set to Public; check `SUPABASE_SERVICE_KEY` |
| JazzCash page says "Please provide valid value for pp_SecureHash" | Integrity Salt, Merchant ID or Password copied wrongly, or mixing sandbox and live values |
