/* eslint-disable no-console */
import "dotenv/config";
import { pool, query, queryOne } from "../lib/db";
import { hashPassword } from "../lib/auth";

async function main() {
  console.log("Seeding demo data...");

  // ---- Super Admin --------------------------------------------------------
  await query(
    `INSERT INTO super_admins (username, password_hash, full_name)
     VALUES ($1, $2, $3)
     ON CONFLICT (username) DO NOTHING`,
    ["admin", await hashPassword("Admin@123"), "Platform Super Admin"]
  );

  // ---- Plans ----------------------------------------------------------------
  type PlanSeed = {
    plan_name: string;
    plan_code: string;
    plan_description: string;
    plan_category: "FREE" | "PAID";
    monthly_price: number;
    yearly_price: number;
    max_shops: number | null;
    max_brands: number | null;
    max_monthly_bills: number | null;
    max_users: number | null;
    max_devices_per_user: number | null;
    trial_period_days: number | null;
    display_order: number;
  };

  const plans: PlanSeed[] = [
    {
      plan_name: "Free",
      plan_code: "FREE",
      plan_description: "Get started at no cost with limited monthly bills and a single user.",
      plan_category: "FREE",
      monthly_price: 0,
      yearly_price: 0,
      max_shops: 1,
      max_brands: 1,
      max_monthly_bills: 100,
      max_users: 2,
      max_devices_per_user: 1,
      trial_period_days: null,
      display_order: 1,
    },
    {
      plan_name: "Basic",
      plan_code: "BASIC",
      plan_description: "For small shops that have outgrown the Free plan.",
      plan_category: "PAID",
      monthly_price: 19,
      yearly_price: 190,
      max_shops: 3,
      max_brands: 1,
      max_monthly_bills: 1000,
      max_users: 5,
      max_devices_per_user: 2,
      trial_period_days: 14,
      display_order: 2,
    },
    {
      plan_name: "Pro",
      plan_code: "PRO",
      plan_description: "Multiple brands and shops with advanced reporting.",
      plan_category: "PAID",
      monthly_price: 49,
      yearly_price: 490,
      max_shops: 10,
      max_brands: 5,
      max_monthly_bills: 10000,
      max_users: 20,
      max_devices_per_user: 3,
      trial_period_days: 14,
      display_order: 3,
    },
    {
      plan_name: "Enterprise",
      plan_code: "ENTERPRISE",
      plan_description: "Custom limits for large multi-brand operations.",
      plan_category: "PAID",
      monthly_price: 199,
      yearly_price: 1990,
      max_shops: null,
      max_brands: null,
      max_monthly_bills: null,
      max_users: null,
      max_devices_per_user: null,
      trial_period_days: 30,
      display_order: 4,
    },
  ];

  const planIds: Record<string, string> = {};
  for (const p of plans) {
    const row = await queryOne<{ id: string }>(
      `INSERT INTO subscription_plans
        (plan_name, plan_code, plan_description, plan_category, monthly_price, yearly_price,
         max_shops, max_brands, max_monthly_bills, max_users, max_devices_per_user,
         trial_period_days, display_order, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'ACTIVE')
       ON CONFLICT (plan_code) DO UPDATE SET plan_name = EXCLUDED.plan_name
       RETURNING id`,
      [
        p.plan_name, p.plan_code, p.plan_description, p.plan_category,
        p.monthly_price, p.yearly_price, p.max_shops, p.max_brands,
        p.max_monthly_bills, p.max_users, p.max_devices_per_user,
        p.trial_period_days, p.display_order,
      ]
    );
    planIds[p.plan_code] = row!.id;
  }

  // ---- Demo customers / companies / subscriptions --------------------------
  async function makeCustomer(opts: {
    name: string; email: string; mobile: string; country: string;
    companyName: string; planCode: keyof typeof planIds;
    subStatus: "ACTIVE" | "TRIALING" | "EXPIRED" | "GRACE";
    startDaysAgo: number; durationDays: number | null;
    billsUsed: number; usersToCreate: number;
    verified?: boolean;
  }) {
    const customer = await queryOne<{ id: string }>(
      `INSERT INTO customer_accounts (full_name, email, mobile_number, password_hash, country, status, registered_at, last_login_at)
       VALUES ($1,$2,$3,$4,$5,$6, now() - ($7 || ' days')::interval, now() - '1 day'::interval)
       ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
       RETURNING id`,
      [
        opts.name, opts.email, opts.mobile,
        await hashPassword("Password@123"), opts.country,
        opts.verified === false ? "PENDING_VERIFICATION" : "ACTIVE",
        opts.startDaysAgo,
      ]
    );

    const company = await queryOne<{ id: string }>(
      `INSERT INTO companies (customer_account_id, company_name, country)
       VALUES ($1,$2,$3) RETURNING id`,
      [customer!.id, opts.companyName, opts.country]
    );

    const brand = await queryOne<{ id: string }>(
      `INSERT INTO brands (company_id, brand_name) VALUES ($1,$2) RETURNING id`,
      [company!.id, `${opts.companyName} Main Brand`]
    );
    const shop = await queryOne<{ id: string }>(
      `INSERT INTO shops (brand_id, shop_name, address) VALUES ($1,$2,$3) RETURNING id`,
      [brand!.id, `${opts.companyName} - Main Branch`, "Doha, Qatar"]
    );

    const startDate = new Date(Date.now() - opts.startDaysAgo * 86400000);
    const endDate = opts.durationDays === null
      ? null
      : new Date(startDate.getTime() + opts.durationDays * 86400000);

    const sub = await queryOne<{ id: string }>(
      `INSERT INTO customer_subscriptions
        (company_id, plan_id, status, start_date, end_date, grace_period_days, renewal_date, last_payment_status)
       VALUES ($1,$2,$3,$4,$5,3,$5,$6)
       RETURNING id`,
      [
        company!.id, planIds[opts.planCode], opts.subStatus,
        startDate.toISOString(), endDate ? endDate.toISOString() : null,
        opts.planCode === "FREE" ? "N/A" : "PAID",
      ]
    );

    await query(
      `INSERT INTO subscription_history (subscription_id, event_type, to_plan_id, note, performed_by)
       VALUES ($1, 'CREATED', $2, 'Initial signup', 'system')`,
      [sub!.id, planIds[opts.planCode]]
    );

    // Admin user for this company
    const adminUser = await queryOne<{ id: string }>(
      `INSERT INTO app_users (company_id, full_name, username, email, password_hash, role, status)
       VALUES ($1,$2,$3,$4,$5,'COMPANY_OWNER','ACTIVE') RETURNING id`,
      [company!.id, opts.name, opts.email.split("@")[0], opts.email, await hashPassword("Password@123")]
    );
    await query(
      `INSERT INTO user_shop_assignments (user_id, shop_id) VALUES ($1,$2)`,
      [adminUser!.id, shop!.id]
    );
    await query(
      `INSERT INTO user_brand_assignments (user_id, brand_id) VALUES ($1,$2)`,
      [adminUser!.id, brand!.id]
    );

    // extra users (to approach / hit the user limit on purpose for some demos)
    for (let i = 0; i < opts.usersToCreate; i++) {
      const u = await queryOne<{ id: string }>(
        `INSERT INTO app_users (company_id, full_name, username, email, password_hash, role, status)
         VALUES ($1,$2,$3,$4,$5,'EMPLOYEE','ACTIVE') RETURNING id`,
        [company!.id, `Employee ${i + 1}`, `${opts.companyName.toLowerCase().replace(/\s+/g, "")}emp${i + 1}`, null, await hashPassword("Password@123")]
      );
      await query(`INSERT INTO user_shop_assignments (user_id, shop_id) VALUES ($1,$2)`, [u!.id, shop!.id]);
    }

    // Bills for this month
    if (opts.billsUsed > 0) {
      for (let i = 0; i < opts.billsUsed; i++) {
        await query(
          `INSERT INTO bills (company_id, shop_id, doc_type, status, amount) VALUES ($1,$2,'SALES_INVOICE','POSTED',$3)`,
          [company!.id, shop!.id, (Math.random() * 200 + 10).toFixed(2)]
        );
      }
      const periodStart = new Date();
      periodStart.setDate(1);
      const periodEnd = new Date(periodStart.getFullYear(), periodStart.getMonth() + 1, 0);
      await query(
        `INSERT INTO monthly_bill_counters (company_id, period_start, period_end, bills_used)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (company_id, period_start) DO UPDATE SET bills_used = $4`,
        [company!.id, periodStart.toISOString().slice(0, 10), periodEnd.toISOString().slice(0, 10), opts.billsUsed]
      );
    }

    // one device session for the admin user
    await query(
      `INSERT INTO device_sessions (user_id, device_label, device_type, browser, ip_address)
       VALUES ($1,$2,'Desktop','Chrome','10.0.0.1')`,
      [adminUser!.id, `${opts.name}'s Laptop`]
    );

    return { customer, company, brand, shop };
  }

  await makeCustomer({
    name: "Fatima Al-Sayed", email: "fatima@brightmart.example", mobile: "+97455501010",
    country: "Qatar", companyName: "BrightMart", planCode: "FREE", subStatus: "ACTIVE",
    startDaysAgo: 10, durationDays: null, billsUsed: 85, usersToCreate: 1,
  });

  await makeCustomer({
    name: "Omar Haddad", email: "omar@cedargroceries.example", mobile: "+97455502020",
    country: "Qatar", companyName: "Cedar Groceries", planCode: "BASIC", subStatus: "ACTIVE",
    startDaysAgo: 20, durationDays: 30, billsUsed: 430, usersToCreate: 3,
  });

  await makeCustomer({
    name: "Layla Noor", email: "layla@urbanthreads.example", mobile: "+97455503030",
    country: "Qatar", companyName: "Urban Threads", planCode: "PRO", subStatus: "ACTIVE",
    startDaysAgo: 25, durationDays: 30, billsUsed: 2100, usersToCreate: 6,
  });

  // Expiring soon (2 days left) — good for the 7/3/1 day warning demo
  await makeCustomer({
    name: "Yusuf Rahman", email: "yusuf@quickfix.example", mobile: "+97455504040",
    country: "Qatar", companyName: "QuickFix Hardware", planCode: "BASIC", subStatus: "ACTIVE",
    startDaysAgo: 28, durationDays: 30, billsUsed: 610, usersToCreate: 2,
  });

  // Already expired, in grace
  await makeCustomer({
    name: "Noor Al-Attiya", email: "noor@sweetbakery.example", mobile: "+97455505050",
    country: "Qatar", companyName: "Sweet Bakery", planCode: "BASIC", subStatus: "ACTIVE",
    startDaysAgo: 31, durationDays: 30, billsUsed: 300, usersToCreate: 1,
  });

  // Fully expired past grace
  await makeCustomer({
    name: "Hassan Ali", email: "hassan@steelworks.example", mobile: "+97455506060",
    country: "Qatar", companyName: "Steelworks Traders", planCode: "PRO", subStatus: "ACTIVE",
    startDaysAgo: 40, durationDays: 30, billsUsed: 120, usersToCreate: 2,
  });

  // Unverified pending account (no company yet)
  await query(
    `INSERT INTO customer_accounts (full_name, email, mobile_number, password_hash, country, status, registered_at)
     VALUES ($1,$2,$3,$4,$5,'PENDING_VERIFICATION', now() - '1 hour'::interval)
     ON CONFLICT (email) DO NOTHING`,
    ["Sara Khalil", "sara@newsignup.example", "+97455507070", await hashPassword("Password@123"), "Qatar"]
  );
  const pending = await queryOne<{ id: string }>(
    `SELECT id FROM customer_accounts WHERE email = 'sara@newsignup.example'`
  );
  if (pending) {
    await query(
      `INSERT INTO email_verification_tokens (customer_account_id, token, otp, expires_at)
       VALUES ($1, $2, '482913', now() + '1 day'::interval)
       ON CONFLICT DO NOTHING`,
      [pending.id, "demo-token-" + pending.id.slice(0, 8)]
    );
  }

  console.log("Seed complete.");
  console.log("Super admin login -> username: admin / password: Admin@123");
  console.log("Demo company logins -> e.g. fatima@brightmart.example / Password@123");
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
