"use server";

import { randomBytes } from "crypto";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { hashPassword, verifyPassword, createSession, getSession, destroySession } from "@/lib/auth";
import { logAudit, notify } from "@/lib/audit";
import { platformNow } from "@/lib/clock";

export type FormState = { error?: string; success?: string } | undefined;

function genOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function registerCustomer(_prev: FormState, formData: FormData): Promise<FormState> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const companyName = String(formData.get("companyName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const mobile = String(formData.get("mobile") ?? "").trim();
  const country = String(formData.get("country") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (!fullName || !companyName || !email || !password) {
    return { error: "Please fill in all required fields." };
  }
  if (password !== confirm) {
    return { error: "Passwords do not match." };
  }
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  const existing = await queryOne(`SELECT id FROM customer_accounts WHERE email = $1`, [email]);
  if (existing) {
    return { error: "An account with this email already exists." };
  }

  const passwordHash = await hashPassword(password);
  const account = await queryOne<{ id: string }>(
    `INSERT INTO customer_accounts (full_name, email, mobile_number, password_hash, country, status)
     VALUES ($1,$2,$3,$4,$5,'PENDING_VERIFICATION') RETURNING id`,
    [fullName, email, mobile, passwordHash, country]
  );

  const token = randomBytes(16).toString("hex");
  const otp = genOtp();
  const now = await platformNow();
  const expires = new Date(now.getTime() + 24 * 3600 * 1000);
  await query(
    `INSERT INTO email_verification_tokens (customer_account_id, token, otp, expires_at)
     VALUES ($1,$2,$3,$4)`,
    [account!.id, token, otp, expires.toISOString()]
  );

  await notify({
    companyId: null,
    notificationType: "VERIFY_EMAIL",
    subject: "Verify your email address",
    body: `[SIMULATED EMAIL to ${email}] Your verification code is ${otp}. Verification link token: ${token}`,
  });
  await logAudit({ action: "REGISTER", actorLabel: email, targetType: "customer_account", targetId: account!.id });

  // Stash pending company name on the session-like cookie-free flow: pass via query string.
  redirect(`/verify?email=${encodeURIComponent(email)}&companyName=${encodeURIComponent(companyName)}&demoOtp=${otp}`);
}

export async function verifyEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const otp = String(formData.get("otp") ?? "").trim();
  const companyName = String(formData.get("companyName") ?? "").trim();

  const account = await queryOne<{ id: string; status: string }>(
    `SELECT id, status FROM customer_accounts WHERE email = $1`,
    [email]
  );
  if (!account) return { error: "Account not found." };
  if (account.status === "ACTIVE") {
    redirect(`/onboarding?companyName=${encodeURIComponent(companyName)}&email=${encodeURIComponent(email)}`);
  }

  const now = await platformNow();
  const tokenRow = await queryOne<{ id: string; otp: string; expires_at: string; consumed_at: string | null }>(
    `SELECT id, otp, expires_at, consumed_at FROM email_verification_tokens
     WHERE customer_account_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [account.id]
  );
  if (!tokenRow) return { error: "No verification code found. Please request a new one." };
  if (tokenRow.consumed_at) return { error: "This code has already been used." };
  if (new Date(tokenRow.expires_at) < now) return { error: "This code has expired. Please resend verification." };
  if (tokenRow.otp !== otp) return { error: "Incorrect verification code." };

  await query(`UPDATE email_verification_tokens SET consumed_at = now() WHERE id = $1`, [tokenRow.id]);
  await query(`UPDATE customer_accounts SET status = 'ACTIVE' WHERE id = $1`, [account.id]);
  await logAudit({ action: "VERIFY_EMAIL", actorLabel: email, targetType: "customer_account", targetId: account.id });

  redirect(`/onboarding?companyName=${encodeURIComponent(companyName)}&email=${encodeURIComponent(email)}`);
}

export async function resendVerification(email: string) {
  const account = await queryOne<{ id: string; status: string }>(
    `SELECT id, status FROM customer_accounts WHERE email = $1`,
    [email]
  );
  if (!account || account.status === "ACTIVE") return;
  const token = randomBytes(16).toString("hex");
  const otp = genOtp();
  const now = await platformNow();
  const expires = new Date(now.getTime() + 24 * 3600 * 1000);
  await query(
    `INSERT INTO email_verification_tokens (customer_account_id, token, otp, expires_at)
     VALUES ($1,$2,$3,$4)`,
    [account.id, token, otp, expires.toISOString()]
  );
  await notify({
    companyId: null,
    notificationType: "VERIFY_EMAIL",
    subject: "Your new verification code",
    body: `[SIMULATED EMAIL to ${email}] Your verification code is ${otp}.`,
  });
  return otp;
}

export async function completeOnboarding(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const companyName = String(formData.get("companyName") ?? "").trim();
  const brandName = String(formData.get("brandName") ?? "").trim() || `${companyName} Main Brand`;
  const shopName = String(formData.get("shopName") ?? "").trim() || `${companyName} - Main Branch`;
  const address = String(formData.get("address") ?? "").trim();
  const adminUsername = String(formData.get("adminUsername") ?? "").trim();

  const account = await queryOne<{ id: string; full_name: string; status: string }>(
    `SELECT id, full_name, status FROM customer_accounts WHERE email = $1`,
    [email]
  );
  if (!account) return { error: "Account not found." };
  if (account.status !== "ACTIVE") return { error: "Please verify your email first." };

  const existingCompany = await queryOne(`SELECT id FROM companies WHERE customer_account_id = $1`, [account.id]);
  if (existingCompany) {
    return { error: "Onboarding already completed for this account." };
  }

  const freePlan = await queryOne<{ id: string }>(
    `SELECT id FROM subscription_plans WHERE plan_code = 'FREE' AND status = 'ACTIVE'`
  );
  if (!freePlan) return { error: "No Free plan is configured. Contact the platform administrator." };

  const company = await queryOne<{ id: string }>(
    `INSERT INTO companies (customer_account_id, company_name, country) VALUES ($1,$2,$3) RETURNING id`,
    [account.id, companyName, null]
  );
  await logAudit({ action: "COMPANY_CREATE", actorLabel: email, companyId: company!.id, targetType: "company", targetId: company!.id });

  const brand = await queryOne<{ id: string }>(
    `INSERT INTO brands (company_id, brand_name) VALUES ($1,$2) RETURNING id`,
    [company!.id, brandName]
  );
  await logAudit({ action: "BRAND_CREATE", actorLabel: email, companyId: company!.id, targetType: "brand", targetId: brand!.id });

  const shop = await queryOne<{ id: string }>(
    `INSERT INTO shops (brand_id, shop_name, address) VALUES ($1,$2,$3) RETURNING id`,
    [brand!.id, shopName, address]
  );
  await logAudit({ action: "SHOP_CREATE", actorLabel: email, companyId: company!.id, targetType: "shop", targetId: shop!.id });

  // Auto-assign Free Plan (per Step 6 of the spec, materialized once the company exists)
  const sub = await queryOne<{ id: string }>(
    `INSERT INTO customer_subscriptions (company_id, plan_id, status, start_date, end_date, last_payment_status)
     VALUES ($1,$2,'ACTIVE', now(), NULL, 'N/A') RETURNING id`,
    [company!.id, freePlan.id]
  );
  await query(
    `INSERT INTO subscription_history (subscription_id, event_type, to_plan_id, note, performed_by)
     VALUES ($1,'CREATED',$2,'Free plan auto-assigned on signup','system')`,
    [sub!.id, freePlan.id]
  );

  const username = adminUsername || email.split("@")[0];
  const adminUser = await queryOne<{ id: string }>(
    `INSERT INTO app_users (company_id, full_name, username, email, password_hash, role, status)
     VALUES ($1,$2,$3,$4,(SELECT password_hash FROM customer_accounts WHERE id = $5),'COMPANY_OWNER','ACTIVE')
     RETURNING id`,
    [company!.id, account.full_name, username, email, account.id]
  );
  await query(`INSERT INTO user_shop_assignments (user_id, shop_id) VALUES ($1,$2)`, [adminUser!.id, shop!.id]);
  await query(`INSERT INTO user_brand_assignments (user_id, brand_id) VALUES ($1,$2)`, [adminUser!.id, brand!.id]);

  await createSession({ kind: "customer", id: account.id, label: account.full_name, companyId: company!.id });
  redirect("/dashboard");
}

export async function loginCompanyUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const identifier = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const deviceLabel = String(formData.get("deviceLabel") ?? "This device");

  const user = await queryOne<{
    id: string; company_id: string; full_name: string; password_hash: string; status: string;
  }>(`SELECT id, company_id, full_name, password_hash, status FROM app_users WHERE email = $1 OR username = $1`, [identifier]);

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    await query(`INSERT INTO login_history (actor_type, actor_label, success) VALUES ('app_user', $1, false)`, [identifier]);
    return { error: "Invalid email/username or password." };
  }
  if (user.status !== "ACTIVE") {
    return { error: "This account has been suspended. Contact your administrator." };
  }

  // Enforce device login limit
  const sub = await queryOne<{ max_devices_per_user: number | null }>(
    `SELECT p.max_devices_per_user FROM customer_subscriptions s
     JOIN subscription_plans p ON p.id = s.plan_id WHERE s.company_id = $1`,
    [user.company_id]
  );
  const activeCount = await queryOne<{ count: string }>(
    `SELECT count(*) FROM device_sessions WHERE user_id = $1 AND revoked_at IS NULL`,
    [user.id]
  );
  const used = Number(activeCount?.count ?? 0);
  const max = sub?.max_devices_per_user ?? null;
  if (max !== null && used >= max) {
    return {
      error: `You have reached your maximum number of logged-in devices (${used}/${max}). Please log out from another device or upgrade your subscription.`,
    };
  }

  const device = await queryOne<{ id: string }>(
    `INSERT INTO device_sessions (user_id, device_label, device_type, browser, ip_address)
     VALUES ($1,$2,'Browser','Unknown','0.0.0.0') RETURNING id`,
    [user.id, deviceLabel]
  );

  await query(`INSERT INTO login_history (actor_type, actor_id, actor_label, success) VALUES ('app_user', $1, $2, true)`, [user.id, identifier]);
  await logAudit({ action: "LOGIN", actorLabel: identifier, companyId: user.company_id });

  await createSession({
    kind: "app_user", id: user.id, label: user.full_name, companyId: user.company_id, deviceSessionId: device!.id,
  });
  redirect("/dashboard");
}

export async function logoutCompanyUser() {
  const appSession = await getSession("app_user");
  if (appSession?.deviceSessionId) {
    await query(`UPDATE device_sessions SET revoked_at = now(), revoked_by = 'self' WHERE id = $1`, [appSession.deviceSessionId]);
  }
  await destroySession("app_user");
  await destroySession("customer");
  redirect("/login");
}
