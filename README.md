# EcoLoop — Backend API

Modular Express.js v5 and MongoDB/Mongoose REST API for **EcoLoop**, a Smart Waste Collection & Recycling Platform supporting **Admin**, **Operator**, and **Customer** roles.

## Key Features
- **Authentication & RBAC**: JWKS JWT verification (`jose`) against Better Auth with strict role and resource ownership middleware.
- **Modular Architecture**: Clean `model` / `controller` / `route` / `validation` separation per domain module.
- **Master Data Management**: Waste Categories, Service Areas, Recycling Centers, and Admin-managed Operator accounts with safe deactivation for referenced records.
- **Collection Lifecycle**: End-to-end 9-state workflow (`REQUESTED` → `APPROVED` → `SCHEDULED` → `COLLECTED` → `AWAITING_PAYMENT` → `PAID` → `COMPLETED`, plus `REJECTED` / `CANCELLED`) with backend-only final fee calculation and sorting weight validation.
- **Stripe Payments**: Server-created Checkout Sessions and idempotent `/api/payments/checkout-verify` verification with database-level duplicate-payment protection.
- **Analytics & Aggregations**: MongoDB aggregation pipelines powering Customer, Operator, and Admin dashboards.
- **Media & Notifications**: Cloudinary image uploads (JPG/PNG/WebP, max 5MB) and MongoDB in-app notifications.
- **Authenticated AI Assistant**: Protected Gemini-powered `/api/ai/chat` endpoint with live waste catalog context and rate limiting.

## Tech Stack
Node.js (ESM) · Express.js v5 · MongoDB & Mongoose · `jose` · Zod · Multer & Cloudinary · Stripe · `@google/genai` · ESLint

## Folder Structure
```text
server/
├── server.js
├── vercel.json
└── src/
    ├── app.js
    ├── config/          # db, cloudinary, stripe
    ├── middleware/      # database, verifyToken, verifyRole, validateRequest, rateLimit, errorHandler
    ├── utils/           # password hashing, lookups, notifications, request numbers
    ├── scripts/         # seed.js
    └── module/          # profile, upload, category, area, recyclingCenter, operator,
                         # request, payment, analytics, notification, ai
```

## Quick Start
```bash
npm install
cp .env.example .env   # Fill in your environment variables
npm run seed           # Seed initial data (optional)
npm run dev            # Start on http://localhost:8000
npm run lint           # Run ESLint
```

## Required Environment Variables
See `.env.example` for the complete list (`MONGODB_URI`, `MONGODB_DB_NAME`, `CLIENT_URL`, `CLOUDINARY_*`, `STRIPE_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`). Never commit `.env` files to version control.
