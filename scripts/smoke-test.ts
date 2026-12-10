/* eslint-disable no-console */
import "dotenv/config";
import { pool, query, queryOne } from "../lib/db";
import { hashPassword, verifyPassword } from "../lib/auth";
import {
  tryCreateBill, getCompanySubscription, reconcileSubscriptionStatus,
  getUserUsage, getDeviceUsage,
} from "../lib/subscription-engine";
import { setSimulatedClock, resetClockToReal, platformNow } from "../lib/clock";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  ok  - ${name}`); }
  else { failed++; console.log(`FAIL  - ${name}`); }
}

async function main() {
  console.log("=== Smoke test: core subscription engine against real Postgres ===\n");

  // 1. Password hashing round-trip
  const hash = await hashPassword("Sup3rSecret!");
  check("password hash verifies correctly", await verifyPassword("Sup3rSecret!", hash));
  check("wrong password rejected", !(await verifyPassword("wrong", hash)));

  // 2. Bill limit enforcement against the seeded Free-plan company (BrightMart, 85/100 used)
  const brightmart = await queryOne<{ id: string }>(`SELECT id FROM companies WHERE company_name = 'BrightMart'`);
  if (!brightmart) throw new Error("Seed data missing — run npm run db:seed first");

  const subBefore = await getCompanySubscription(brightmart.id);
  console.log(`\nBrightMart plan: ${subBefore!.plan.plan_name}, bill limit: ${subBefore!.plan.max_monthly_bills}`);

  // push bills from 85 up to 100 (15 more should succeed), then the 101st should block
  let lastResult;
  for (let i = 0; i < 16; i++) {
    lastResult = await tryCreateBill({
      companyId: brightmart.id, docType: "SALES_INVOICE", amount: 10, actorLabel: "smoke-test",
    });
  }
  check("16th consecutive bill beyond the limit is blocked", lastResult!.ok === false && lastResult!.reason === "BILL_LIMIT_REACHED");

  const blockedNotification = await queryOne(
    `SELECT 1 FROM notification_history WHERE company_id = $1 AND notification_type = 'BILL_LIMIT' ORDER BY sent_at DESC LIMIT 1`,
    [brightmart.id]
  );
  check("bill-limit notification was recorded", !!blockedNotification);

  // 3. Sales return should NOT count against the limit even when at/over limit
  const returnResult = await tryCreateBill({
    companyId: brightmart.id, docType: "SALES_RETURN", amount: 5, actorLabel: "smoke-test",
  });
  check("sales return succeeds even at bill limit (not counted)", returnResult.ok === true);

  // 4. User limit enforcement (Free plan max_users = 2; BrightMart already has 1 admin + 1 employee = 2)
  const subNow = await getCompanySubscription(brightmart.id);
  const userUsage = await getUserUsage(brightmart.id, subNow!.plan);
  check(`user usage reflects seeded data (used=${userUsage.used}, max=${userUsage.max})`, userUsage.max !== null && userUsage.used >= 1);

  // 5. Device limit enforcement
  const adminUser = await queryOne<{ id: string }>(
    `SELECT id FROM app_users WHERE company_id = $1 AND role = 'COMPANY_OWNER'`, [brightmart.id]
  );
  const deviceUsage = await getDeviceUsage(adminUser!.id, subNow!.plan);
  check(`device usage computed for admin user (used=${deviceUsage.used}, max=${deviceUsage.max})`, deviceUsage.max !== null);

  // 6. Subscription expiry via simulated clock — use Cedar Groceries (30-day Basic plan, 20 days in)
  const cedar = await queryOne<{ id: string }>(`SELECT id FROM companies WHERE company_name = 'Cedar Groceries'`);
  const cedarSubBefore = await reconcileSubscriptionStatus(cedar!.id);
  check("Cedar Groceries starts ACTIVE", cedarSubBefore!.status === "ACTIVE");

  // jump the platform clock forward 40 days (past its 30-day term + 3-day grace)
  const future = new Date(Date.now() + 40 * 86400000);
  await setSimulatedClock(future);
  const cedarSubAfter = await reconcileSubscriptionStatus(cedar!.id);
  check("Cedar Groceries becomes EXPIRED after simulated clock advances past term + grace", cedarSubAfter!.status === "EXPIRED");

  const expiredBillAttempt = await tryCreateBill({ companyId: cedar!.id, docType: "SALES_INVOICE", amount: 1, actorLabel: "smoke-test" });
  check("billing is blocked once subscription is EXPIRED", expiredBillAttempt.ok === false && expiredBillAttempt.reason === "SUBSCRIPTION_NOT_ACTIVE");

  const expiredNotification = await queryOne(
    `SELECT 1 FROM notification_history WHERE company_id = $1 AND notification_type = 'EXPIRED'`, [cedar!.id]
  );
  check("expiry notification was recorded", !!expiredNotification);

  // restore the clock for anyone continuing to use the running dev server interactively
  await resetClockToReal();
  const now = await platformNow();
  check("clock resets to real time", Math.abs(now.getTime() - Date.now()) < 5000);

  console.log(`\n=== ${passed} passed, ${failed} failed ===`);
  await pool.end();
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
