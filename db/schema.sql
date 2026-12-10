-- ============================================================================
-- Multi-Tenant Inventory & Accounting SaaS Platform
-- Phase 1 database schema (Super Admin / Subscriptions / Tenancy scope only)
-- Postgres 16
-- ============================================================================

-- Clean slate for the prototype (safe to re-run)
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;

CREATE EXTENSION IF NOT EXISTS pgcrypto; -- gen_random_uuid()

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------
CREATE TYPE plan_category AS ENUM ('FREE', 'PAID');
CREATE TYPE plan_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE billing_cycle AS ENUM ('MONTHLY', 'YEARLY', 'CUSTOM');

CREATE TYPE account_status AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED');
CREATE TYPE subscription_status AS ENUM ('TRIALING', 'ACTIVE', 'GRACE', 'EXPIRED', 'SUSPENDED', 'CANCELLED');
CREATE TYPE payment_status AS ENUM ('PAID', 'PENDING', 'FAILED', 'N/A');

CREATE TYPE user_role AS ENUM ('SUPER_ADMIN', 'COMPANY_OWNER', 'STORE_ADMIN', 'GROUP_LOGIN', 'EMPLOYEE');
CREATE TYPE audit_action AS ENUM (
  'REGISTER', 'VERIFY_EMAIL', 'LOGIN', 'LOGOUT',
  'PLAN_CREATE', 'PLAN_UPDATE', 'PLAN_DELETE',
  'SUBSCRIPTION_ASSIGN', 'SUBSCRIPTION_CHANGE', 'SUBSCRIPTION_EXTEND',
  'SUBSCRIPTION_SUSPEND', 'SUBSCRIPTION_ACTIVATE', 'SUBSCRIPTION_RENEW',
  'LIMIT_OVERRIDE', 'USER_CREATE', 'USER_SUSPEND', 'USER_REACTIVATE',
  'SESSION_REVOKE', 'COMPANY_CREATE', 'BRAND_CREATE', 'SHOP_CREATE',
  'BILL_CREATE', 'BILL_BLOCKED', 'SIMULATED_CLOCK_SET'
);
CREATE TYPE bill_doc_type AS ENUM ('SALES_INVOICE', 'POS_RECEIPT', 'SALES_RETURN');
CREATE TYPE bill_status AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- ----------------------------------------------------------------------------
-- PLATFORM CLOCK (lets the prototype simulate "today" without real waiting)
-- ----------------------------------------------------------------------------
CREATE TABLE platform_clock (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  simulated_now TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_simulated BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO platform_clock (id, simulated_now, is_simulated) VALUES (1, now(), false);

-- ----------------------------------------------------------------------------
-- SUBSCRIPTION PLANS
-- ----------------------------------------------------------------------------
CREATE TABLE subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_name TEXT NOT NULL,
  plan_code TEXT NOT NULL UNIQUE,
  plan_description TEXT,
  plan_category plan_category NOT NULL DEFAULT 'PAID',
  monthly_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  yearly_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  billing_cycle billing_cycle NOT NULL DEFAULT 'MONTHLY',
  subscription_duration_days INTEGER NOT NULL DEFAULT 30,
  max_shops INTEGER,              -- NULL = unlimited
  max_brands INTEGER,             -- NULL = unlimited
  max_monthly_bills INTEGER,      -- NULL = unlimited
  max_users INTEGER,              -- NULL = unlimited
  max_devices_per_user INTEGER,   -- NULL = unlimited
  available_modules JSONB NOT NULL DEFAULT '["inventory","accounting","pos"]',
  access_permissions JSONB NOT NULL DEFAULT '{}',
  trial_period_days INTEGER,
  limit_behavior TEXT NOT NULL DEFAULT 'BLOCK', -- BLOCK | ALLOW_WITH_APPROVAL
  status plan_status NOT NULL DEFAULT 'ACTIVE',
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- CUSTOMER ACCOUNTS (the person who self-registers)
-- ----------------------------------------------------------------------------
CREATE TABLE customer_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  mobile_number TEXT,
  password_hash TEXT NOT NULL,
  country TEXT,
  status account_status NOT NULL DEFAULT 'PENDING_VERIFICATION',
  registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ,
  suspended_at TIMESTAMPTZ,
  suspended_reason TEXT
);

CREATE TABLE email_verification_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_account_id UUID NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  otp TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- TENANCY: Company -> Brand -> Shop
-- ----------------------------------------------------------------------------
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_account_id UUID NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  legal_name TEXT,
  country TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Qatar',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  brand_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  shop_name TEXT NOT NULL,
  address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- USERS (store admins, employees, group logins) + roles + assignments
-- ----------------------------------------------------------------------------
CREATE TABLE app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  username TEXT NOT NULL,
  email TEXT,
  password_hash TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'EMPLOYEE',
  is_group_login BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'ACTIVE', -- ACTIVE | SUSPENDED
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, username)
);

CREATE TABLE user_shop_assignments (
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, shop_id)
);

CREATE TABLE user_brand_assignments (
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, brand_id)
);

-- ----------------------------------------------------------------------------
-- SUBSCRIPTIONS
-- ----------------------------------------------------------------------------
CREATE TABLE customer_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL UNIQUE REFERENCES companies(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  status subscription_status NOT NULL DEFAULT 'TRIALING',
  start_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  end_date TIMESTAMPTZ,                 -- NULL = no expiry (e.g. open-ended Free)
  grace_period_days INTEGER NOT NULL DEFAULT 3,
  renewal_date TIMESTAMPTZ,
  last_payment_status payment_status NOT NULL DEFAULT 'N/A',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE subscription_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES customer_subscriptions(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL, -- CREATED | PLAN_CHANGED | RENEWED | EXTENDED | SUSPENDED | ACTIVATED | EXPIRED | OVERRIDE
  from_plan_id UUID REFERENCES subscription_plans(id),
  to_plan_id UUID REFERENCES subscription_plans(id),
  note TEXT,
  performed_by TEXT, -- 'system' or admin username
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- USAGE TRACKING
-- ----------------------------------------------------------------------------
CREATE TABLE monthly_bill_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  bills_used INTEGER NOT NULL DEFAULT 0,
  UNIQUE (company_id, period_start)
);

CREATE TABLE bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  shop_id UUID REFERENCES shops(id),
  doc_type bill_doc_type NOT NULL DEFAULT 'SALES_INVOICE',
  status bill_status NOT NULL DEFAULT 'POSTED',
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  counted_against_limit BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE device_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  device_label TEXT NOT NULL,
  device_type TEXT,
  browser TEXT,
  ip_address TEXT,
  login_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  revoked_by TEXT
);

CREATE TABLE login_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type TEXT NOT NULL, -- 'customer_account' | 'app_user' | 'super_admin'
  actor_id UUID,
  actor_label TEXT,
  ip_address TEXT,
  success BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- PAYMENTS, UPGRADES, NOTIFICATIONS, AUDIT
-- ----------------------------------------------------------------------------
CREATE TABLE payment_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES customer_subscriptions(id),
  amount NUMERIC(12,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status payment_status NOT NULL DEFAULT 'PENDING',
  method TEXT NOT NULL DEFAULT 'SIMULATED',
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE upgrade_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  from_plan_id UUID REFERENCES subscription_plans(id),
  to_plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'COMPLETED', -- COMPLETED | PENDING
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notification_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'EMAIL_SIMULATED',
  notification_type TEXT NOT NULL, -- EXPIRY_7D | EXPIRY_3D | EXPIRY_1D | EXPIRED | BILL_LIMIT | USER_LIMIT | DEVICE_LIMIT | SHOP_LIMIT | VERIFY_EMAIL
  subject TEXT,
  body TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action audit_action NOT NULL,
  actor_label TEXT NOT NULL, -- who did it
  company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  target_type TEXT,
  target_id TEXT,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- SUPER ADMIN
-- ----------------------------------------------------------------------------
CREATE TABLE super_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- INDEXES
-- ----------------------------------------------------------------------------
CREATE INDEX idx_companies_customer ON companies(customer_account_id);
CREATE INDEX idx_brands_company ON brands(company_id);
CREATE INDEX idx_shops_brand ON shops(brand_id);
CREATE INDEX idx_users_company ON app_users(company_id);
CREATE INDEX idx_bills_company_created ON bills(company_id, created_at);
CREATE INDEX idx_subs_company ON customer_subscriptions(company_id);
CREATE INDEX idx_audit_company ON audit_logs(company_id);
CREATE INDEX idx_device_sessions_user ON device_sessions(user_id);
