# EcoLoop — Smart Waste Collection & Recycling Platform (Backend API)

Modular Express.js v5 and MongoDB/Mongoose REST API powering **EcoLoop**, a role-based Smart Waste Collection & Recycling Platform for **Customers**, **Operators**, and **Admins**.

---

## Core Capabilities

- **Zero-Trust Auth & Ownership Enforcement**: Verifies Better Auth EdDSA/JWT tokens via multi-origin JWKS (`jose`), checks live account active status in MongoDB, and enforces role guards (`verifyAdmin`, `verifyOperator`, `verifyCustomer`) plus per-document resource ownership.
- **Collection Lifecycle State Machine**: Enforces the full 9-status workflow (`REQUESTED` → `APPROVED` → `SCHEDULED` → `COLLECTED` → `AWAITING_PAYMENT` → `PAID` → `COMPLETED`, plus `REJECTED` and `CANCELLED`) completely separated from `paymentStatus` (`UNPAID`, `PENDING`, `PAID`, `FAILED`).
- **Authoritative Backend Calculations**:
  - Snapshots Admin-defined `pricePerKg` onto each request item at creation time.
  - Computes `finalFee = Sum(actualWeightKg × unitPricePerKg)` strictly on the server — Operators cannot alter unit prices or enter arbitrary fees.
  - Validates `recyclableWeightKg + nonRecyclableWeightKg === actualWeightKg` before allowing completion.
- **Verified Stripe Checkout Payments**: Creates Checkout Sessions from backend-calculated amounts, performs live server-side verification (`stripe.checkout.sessions.retrieve`), checks ownership/amount/currency, and prevents duplicate successful payments via both application logic and a MongoDB partial unique index.
- **MongoDB Aggregation Analytics**: Multi-stage `$facet` / `$unwind` / `$group` pipelines generate real-time Customer, Operator, and Admin metrics (category distribution, recycled vs. non-recycled split, monthly volume & revenue, area statistics, recycling center performance, and status breakdown).
- **Validated Image Uploads & Notifications**: Multer memory uploads with strict MIME (`JPG/PNG/WebP`) and `5 MB` size validation streamed to Cloudinary, plus persistent MongoDB notifications scoped by user.
- **Authenticated AI Recycling Assistant**: Rate-limited Gemini API endpoint (`/api/ai/chat`) grounded with live active waste categories and service areas, paired with anti-hallucination instructions and automatic fast-model fallback.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Runtime & Server | Node.js (ESM) · Express.js v5 · CORS |
| Database | MongoDB · Mongoose |
| Security & Validation | `jose` (JWKS JWT verification) · Zod · Custom rate limiter |
| Media & Payments | Multer · Cloudinary · Stripe SDK |
| AI Integration | `@google/genai` (Gemini API) |

---

## Architecture & Folder Structure

```text
server/
├── server.js               # Local HTTP entry point
├── vercel.json             # Vercel serverless routing configuration
└── src/
    ├── app.js              # Express app, CORS, middleware & route mounting
    ├── config/             # db.js (serverless pooling), cloudinary.js, stripe.js
    ├── middleware/         # databaseMiddleware, verifyToken, verifyRole, validateRequest, rateLimit, errorHandler
    ├── utils/              # hashPassword, userLookup, notificationHelper, requestNumber
    ├── scripts/            # seed.js (optional initial catalog & accounts)
    └── module/             # Domain modules (model / controller / route / validation)
        ├── profile/
        ├── upload/
        ├── category/
        ├── area/
        ├── recyclingCenter/
        ├── operator/
        ├── request/
        ├── payment/
        ├── analytics/
        ├── notification/
        └── ai/
```

---

## API Overview

| Base Path | Access | Summary |
| :--- | :--- | :--- |
| `GET /` | Public | Health check endpoint |
| `/api/categories` | Public (active) / Admin (CRUD) | Waste categories & per-kg pricing |
| `/api/areas` | Public (active) / Admin (CRUD) | Active service zones |
| `/api/recycling-centers` | Auth (active) / Admin (CRUD) | Partner recycling facilities |
| `/api/operators` | Admin | Provision, manage & inspect Operator accounts |
| `/api/requests` | Role & ownership scoped | Create, approve/assign, reject, cancel, schedule, collect, confirm fee, record recycling, complete |
| `/api/payments` | Customer / Admin | Create Stripe session, verify checkout server-side, view payment records |
| `/api/analytics` | Customer / Operator / Admin | Live MongoDB aggregation pipelines per role |
| `/api/notifications` | Authenticated | List user notifications & mark read |
| `/api/profile` | Authenticated | Fetch & update own profile |
| `/api/upload` | Authenticated | Validated image upload to Cloudinary (`JPG/PNG/WebP`, max `5 MB`) |
| `/api/ai/chat` | Authenticated + Rate-Limited | Gemini-powered EcoBot waste & recycling assistant |

---

## Local Development Setup

### Prerequisites
- Node.js 20+
- MongoDB Atlas (or local MongoDB)
- Cloudinary, Stripe (test mode), and Gemini API credentials

### Installation & Commands
```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (never commit .env files)
cp .env.example .env

# 3. (Optional) Seed default categories, service areas, and recycling centers
npm run seed

# 4. Start development server on http://localhost:8000
npm run dev
```

### Quality Scripts
```bash
npm run lint    # Run ESLint across src/
npm run start   # Start production server
```

---

## Environment Variables

Configure these keys in `.env` (or Vercel project settings). See `.env.example` for template format — **never commit real keys, passwords, or connection strings**.

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `PORT` | Optional | Local listen port (default `8000`) |
| `NODE_ENV` | Optional | `development` or `production` |
| `MONGODB_URI` | Yes | MongoDB connection string |
| `MONGODB_DB_NAME` | Yes | Database name (e.g., `ecoloop`) |
| `CLIENT_URL` | Yes | Comma-separated allowed frontend origins (used for CORS, JWKS & Stripe redirects) |
| `CLOUDINARY_CLOUD_NAME` | Yes | Cloudinary cloud identifier |
| `CLOUDINARY_API_KEY` | Yes | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Yes | Cloudinary API secret |
| `STRIPE_SECRET_KEY` | Yes | Stripe secret key |
| `GEMINI_API_KEY` | Yes | Google Gemini API key |
| `GEMINI_MODEL` | Optional | Preferred Gemini model (defaults to fast Flash-Lite fallback chain) |

---

## Deployment Notes (Vercel)
1. Import the backend repository into Vercel (`vercel.json` routes all requests to `src/app.js`).
2. Add all required environment variables in **Project Settings → Environment Variables**.
3. Set `CLIENT_URL` to your deployed frontend URL (comma-separated if supporting both preview and production origins).
4. Ensure your MongoDB Atlas Network Access allows connections from Vercel serverless IPs.
