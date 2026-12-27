# EcoLoop — Backend API (`server`)

Modular Express.js v5 + MongoDB/Mongoose REST API powering **EcoLoop**, a Smart Waste Collection & Recycling Platform supporting **Admin**, **Operator**, and **Customer** roles.

## Tech Stack
- **Runtime & Framework**: Node.js (ESM `"type": "module"`), Express.js v5
- **Database**: MongoDB Atlas + Mongoose (serverless cached connection)
- **Authentication & RBAC**: JWKS JWT verification via `jose` against Better Auth (`/api/auth/jwks`) + authoritative MongoDB active/role & resource ownership middleware
- **Validation**: Zod request body schemas
- **Image Hosting**: Multer (memory storage, 5MB limit, JPG/PNG/WebP) + Cloudinary v2
- **Payments**: Stripe Checkout Sessions + idempotent server-side `/api/payments/checkout-verify`
- **AI Assistant**: Google Gemini (`@google/genai`) with live MongoDB waste catalog context & rate limiting

## Modular Folder Structure
```text
server/
├── server.js                  # Entry point (local listen + serverless export)
├── vercel.json                # Vercel Node serverless configuration
├── eslint.config.js           # Flat ESLint config
└── src/
    ├── app.js                 # Express app, dynamic CORS, databaseMiddleware, routes
    ├── config/                # db.js, cloudinary.js, stripe.js
    ├── middleware/            # databaseMiddleware, verifyToken, verifyRole, validateRequest, rateLimit, errorHandler
    ├── utils/                 # hashPassword, userLookup, notificationHelper, requestNumber
    ├── scripts/seed.js        # Idempotent Admin, Operator, Customer & Master Data seeder
    └── module/
        ├── profile/           # GET/PATCH /api/profile
        ├── upload/            # POST /api/upload
        ├── category/          # /api/categories (active public + Admin CRUD & safe deactivate)
        ├── area/              # /api/areas (active public + Admin CRUD & safe deactivate)
        ├── recyclingCenter/   # /api/recycling-centers (active + Admin CRUD)
        ├── operator/          # /api/operators (Admin CRUD + live stats + safe deactivate)
        ├── request/           # /api/requests (9-state lifecycle, backend final fee, sorting split)
        ├── payment/           # /api/payments (Stripe Checkout + idempotent checkout-verify)
        ├── analytics/         # /api/analytics (Customer, Operator & Challenge 3 Admin aggregations)
        ├── notification/      # /api/notifications (in-app notifications)
        └── ai/                # POST /api/ai/chat (Gemini EcoBot assistant)
```

## Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your credentials:
   - `MONGODB_URI`, `MONGODB_DB_NAME=ecoloop`
   - `CLIENT_URL=http://localhost:3000`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `STRIPE_SECRET_KEY` (Stripe Test Mode key)
   - `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.8-flash`
3. Seed initial Admin, demo accounts, and master data:
   ```bash
   npm run seed
   ```
4. Start development server (`http://localhost:8000`):
   ```bash
   npm run dev
   ```
5. Run ESLint check:
   ```bash
   npm run lint
   ```

## Vercel Deployment (`EcoLoop-Backend`)
1. Push this repository to GitHub (`https://github.com/imranonweb/EcoLoop-Backend.git`).
2. In [Vercel Dashboard](https://vercel.com/new), import `EcoLoop-Backend`.
3. Keep **Root Directory** as `./` (`vercel.json` is pre-configured).
4. Add all Environment Variables from `.env` in Vercel Project Settings:
   - `NODE_ENV=production`
   - `MONGODB_URI` & `MONGODB_DB_NAME=ecoloop`
   - `CLIENT_URL=https://your-frontend-domain.vercel.app` *(comma-separated origins supported, e.g. `https://your-frontend.vercel.app,http://localhost:3000`)*
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `STRIPE_SECRET_KEY`
   - `GEMINI_API_KEY` & `GEMINI_MODEL=gemini-3.8-flash`
5. Deploy and verify `GET https://your-backend-domain.vercel.app/` returns `{"success":true,"status":"healthy"}`.
