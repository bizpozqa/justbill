# InvoAccount Cloud — Phase 1 Prototype

Multi-tenant Inventory & Accounting SaaS platform. **Phase 1 only**: Super Admin
dashboard, customer self-registration, subscription plans, usage-limit
enforcement, and subscription expiry management, exactly as scoped in the
spec. Inventory, Accounting and POS modules are deliberately not built —
only a POS *mock* screen exists, to demonstrate limit/expiry enforcement at
the point of sale.

## Stack

- **Frontend/Backend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Database**: PostgreSQL 16 (raw SQL via `pg`, see note below)
- **Auth**: Custom session cookies (JWT via `jose`) + `bcryptjs` password hashing
- **Charts**: Recharts

### Why raw SQL instead of Prisma

The spec asked for Prisma. In this sandbox, every stable Prisma version
(5–7) needs to download a query-engine binary from `binaries.prisma.sh` at
install time, and that host is blocked by this environment's network
policy. The only version that installs cleanly here is **Prisma 8**, which
is still a release candidate with a materially different schema format
(`contract.prisma`, a separate "orm" package per database target) that I
didn't trust for a 20-table production-style schema under time pressure.

Instead, the data layer is a plain `db/schema.sql` + a thin `pg`-based
query helper (`lib/db.ts`). This is fully stable, uses the exact same
Postgres database Prisma would, and is a small, isolated layer — swapping
in Prisma later (once a stable release is installable here, or in a normal
environment) is a contained job, not a rewrite.

## Running it

```bash
npm install
# create/point DATABASE_URL at a Postgres 16 database (see .env)
npm run db:migrate   # applies db/schema.sql (drops and recreates the schema — dev only)
npm run db:seed      # seeds plans, a super admin, and 6 demo companies in various states
npm run dev
```

Visit `http://localhost:3000`.

- **Super Admin**: `/admin/login` → `admin` / `Admin@123`
- **Demo company login**: `/login` → `fatima@brightmart.example` / `Password@123`
  (see `scripts/seed.ts` for the other five demo companies — one near its
  bill limit, one expiring in 2 days, one in grace period, one fully
  expired, etc.)
- **New signup flow**: `/register` → verify with the on-screen simulated
  OTP → onboarding → dashboard.

## What's simulated (clearly labeled in the UI)

- **Email delivery**: verification codes are shown directly on screen and
  logged to `notification_history` with `channel = 'EMAIL_SIMULATED'`.
  No real email is ever sent.
- **Payments**: upgrades apply instantly with no real payment gateway.
  `payment_records.method` defaults to `'SIMULATED'`.
- **The platform clock**: a single row in `platform_clock` is the "now"
  every expiry/usage calculation reads, instead of `Date.now()`. The
  Super Admin dashboard has a clock widget (set an exact date, or jump
  +1/+7/+30 days) so you can watch subscriptions expire without waiting
  for real time to pass. "Reset to real time" returns to normal.

## Architecture

```
SaaS Platform
 └─ Customer Account (self-registers, verifies email)
     └─ Company (one per customer in Phase 1)
         └─ Subscription (1:1 with Company; plan + status + dates)
         └─ Brands
             └─ Shops / Branches
         └─ App Users (Company Owner / Store Admin / Group Login / Employee)
             └─ Device Sessions (device-login-limit enforcement)
```

Key tables: `customer_accounts`, `email_verification_tokens`, `companies`,
`brands`, `shops`, `app_users`, `user_shop_assignments`,
`user_brand_assignments`, `subscription_plans`, `customer_subscriptions`,
`subscription_history`, `monthly_bill_counters`, `bills`,
`device_sessions`, `login_history`, `payment_records`, `upgrade_requests`,
`notification_history`, `audit_logs`, `super_admins`, `platform_clock`.
Full DDL: `db/schema.sql`.

Core business logic lives in `lib/subscription-engine.ts`:
- `reconcileSubscriptionStatus` — the single source of truth for whether a
  subscription is ACTIVE / GRACE / EXPIRED, evaluated against the platform
  clock on every relevant page load (not a cron — there's no "later" in a
  prototype with a simulated clock).
- `tryCreateBill` — backend-enforced monthly bill allowance, with sales
  returns excluded from the count, and audit logging on block.
- `getUserUsage` / `getDeviceUsage` / `getShopUsage` / `getBrandUsage` —
  backend-enforced limits checked before every create action
  (`lib/actions/company-actions.ts`, `lib/actions/customer-auth.ts`).

Three session types (all JWT cookies, `lib/auth.ts`): `super_admin`,
`customer` (the self-registering owner, pre-first-login), `app_user`
(company users, tied 1:1 to a `device_sessions` row so the device limit
can be enforced and sessions can be revoked).

Server Actions (`lib/actions/*.ts`) are used instead of separate REST
route handlers for most mutations — this is the idiomatic Next.js
App Router approach and functionally equivalent to a Node.js REST backend
(same server, same validation, same database), just without the extra
boilerplate of hand-written route files for a prototype under a tight
scope. All of it runs on the Node.js server; nothing executes client-side.

## Demonstrated interactions (per spec section 14)

Registering a new customer, verifying email (simulated), auto-assigning
the Free Plan, creating/editing a paid plan, changing plan limits,
reaching the bill limit, reaching the user limit, reaching the device
limit, triggering upgrade notifications, upgrading a subscription,
changing subscription expiry dates (admin override + extend buttons),
automatically expiring a subscription via the simulated clock, and
displaying expiry information on both the dashboard and the POS mock.

## Verification

- `npm run build` — full production build, 0 type errors.
- `npx tsx scripts/smoke-test.ts` — exercises the real business logic
  against the live Postgres database: bill-limit blocking, sales-return
  exemption, user/device usage counting, and the full expire-via-
  simulated-clock path, including that blocked billing and expiry both
  write to `notification_history`. All 12 checks pass.
  (Re-run `npm run db:migrate && npm run db:seed` afterwards to restore a
  clean demo state, since the smoke test posts real bills and advances
  the clock.)

## Explicitly not done (per the spec's own instructions)

- No deployment, no production payment gateway.
- No Inventory, Accounting, or real POS modules (Phases 2–4).
- No consolidated brand/company reporting beyond what's in `/admin/reports`
  (Phase 5).
