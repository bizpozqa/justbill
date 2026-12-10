"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { setSimulatedClock, resetClockToReal, advanceClockDays } from "@/lib/clock";
import { logAudit } from "@/lib/audit";
import { reconcileSubscriptionStatus } from "@/lib/subscription-engine";

export type ActionResult = { error?: string; success?: string } | undefined;

async function requireAdmin() {
  const admin = await getSession("super_admin");
  if (!admin) redirect("/admin/login");
  return admin;
}

export async function setClock(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const dateStr = String(formData.get("date") ?? "");
  if (!dateStr) return { error: "Pick a date." };
  await setSimulatedClock(new Date(dateStr));
  await logAudit({ action: "SIMULATED_CLOCK_SET", actorLabel: admin.label, reason: `Set to ${dateStr}` });
  await reconcileAll();
  revalidatePath("/", "layout");
  return { success: `Simulated clock set to ${new Date(dateStr).toDateString()}.` };
}

export async function advanceClock(days: number) {
  const admin = await requireAdmin();
  const next = await advanceClockDays(days);
  await logAudit({ action: "SIMULATED_CLOCK_SET", actorLabel: admin.label, reason: `Advanced by ${days} day(s) to ${next.toDateString()}` });
  await reconcileAll();
  revalidatePath("/", "layout");
}

export async function resetClock() {
  const admin = await requireAdmin();
  await resetClockToReal();
  await logAudit({ action: "SIMULATED_CLOCK_SET", actorLabel: admin.label, reason: "Reset to real time" });
  await reconcileAll();
  revalidatePath("/", "layout");
}

async function reconcileAll() {
  const companies = await query<{ id: string }>(`SELECT id FROM companies`);
  for (const c of companies) {
    await reconcileSubscriptionStatus(c.id);
  }
}

// ---- Plans ---------------------------------------------------------------

function parseLimit(formData: FormData, key: string): number | null {
  const unlimited = formData.get(`${key}_unlimited`);
  if (unlimited) return null;
  const raw = formData.get(key);
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export async function savePlan(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const planName = String(formData.get("planName") ?? "").trim();
  const planCode = String(formData.get("planCode") ?? "").trim().toUpperCase();
  const planDescription = String(formData.get("planDescription") ?? "");
  const planCategory = String(formData.get("planCategory") ?? "PAID");
  const monthlyPrice = Number(formData.get("monthlyPrice") ?? 0);
  const yearlyPrice = Number(formData.get("yearlyPrice") ?? 0);
  const trialDays = formData.get("trialPeriodDays") ? Number(formData.get("trialPeriodDays")) : null;
  const limitBehavior = String(formData.get("limitBehavior") ?? "BLOCK");
  const displayOrder = Number(formData.get("displayOrder") ?? 0);
  const status = String(formData.get("status") ?? "ACTIVE");

  if (!planName || !planCode) return { error: "Plan name and code are required." };

  const maxShops = parseLimit(formData, "maxShops");
  const maxBrands = parseLimit(formData, "maxBrands");
  const maxBills = parseLimit(formData, "maxBills");
  const maxUsers = parseLimit(formData, "maxUsers");
  const maxDevices = parseLimit(formData, "maxDevices");

  if (id) {
    await query(
      `UPDATE subscription_plans SET
        plan_name=$1, plan_code=$2, plan_description=$3, plan_category=$4,
        monthly_price=$5, yearly_price=$6, max_shops=$7, max_brands=$8,
        max_monthly_bills=$9, max_users=$10, max_devices_per_user=$11,
        trial_period_days=$12, limit_behavior=$13, display_order=$14, status=$15,
        updated_at = now()
       WHERE id = $16`,
      [planName, planCode, planDescription, planCategory, monthlyPrice, yearlyPrice,
        maxShops, maxBrands, maxBills, maxUsers, maxDevices, trialDays, limitBehavior,
        displayOrder, status, id]
    );
    await logAudit({ action: "PLAN_UPDATE", actorLabel: admin.label, targetType: "subscription_plan", targetId: id });
  } else {
    const existing = await queryOne(`SELECT id FROM subscription_plans WHERE plan_code = $1`, [planCode]);
    if (existing) return { error: "A plan with this code already exists." };
    const row = await queryOne<{ id: string }>(
      `INSERT INTO subscription_plans
        (plan_name, plan_code, plan_description, plan_category, monthly_price, yearly_price,
         max_shops, max_brands, max_monthly_bills, max_users, max_devices_per_user,
         trial_period_days, limit_behavior, display_order, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
      [planName, planCode, planDescription, planCategory, monthlyPrice, yearlyPrice,
        maxShops, maxBrands, maxBills, maxUsers, maxDevices, trialDays, limitBehavior,
        displayOrder, status]
    );
    await logAudit({ action: "PLAN_CREATE", actorLabel: admin.label, targetType: "subscription_plan", targetId: row!.id });
  }

  revalidatePath("/admin/plans");
  redirect("/admin/plans");
}

export async function togglePlanStatus(id: string) {
  const admin = await requireAdmin();
  const plan = await queryOne<{ status: string }>(`SELECT status FROM subscription_plans WHERE id = $1`, [id]);
  if (!plan) return;
  const next = plan.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
  await query(`UPDATE subscription_plans SET status = $1, updated_at = now() WHERE id = $2`, [next, id]);
  await logAudit({ action: "PLAN_UPDATE", actorLabel: admin.label, targetType: "subscription_plan", targetId: id, reason: `Status -> ${next}` });
  revalidatePath("/admin/plans");
}

export async function deletePlan(id: string) {
  const admin = await requireAdmin();
  const inUse = await queryOne(`SELECT id FROM customer_subscriptions WHERE plan_id = $1 LIMIT 1`, [id]);
  if (inUse) return { error: "Cannot delete a plan with active subscriptions." };
  await query(`DELETE FROM subscription_plans WHERE id = $1`, [id]);
  await logAudit({ action: "PLAN_DELETE", actorLabel: admin.label, targetType: "subscription_plan", targetId: id });
  revalidatePath("/admin/plans");
}

// ---- Customers -------------------------------------------------------------

export async function suspendCustomer(id: string, reason: string) {
  const admin = await requireAdmin();
  await query(`UPDATE customer_accounts SET status = 'SUSPENDED', suspended_at = now(), suspended_reason = $1 WHERE id = $2`, [reason, id]);
  await logAudit({ action: "USER_SUSPEND", actorLabel: admin.label, targetType: "customer_account", targetId: id, reason });
  revalidatePath("/admin/customers");
}

export async function reactivateCustomer(id: string) {
  const admin = await requireAdmin();
  await query(`UPDATE customer_accounts SET status = 'ACTIVE', suspended_at = NULL, suspended_reason = NULL WHERE id = $1`, [id]);
  await logAudit({ action: "USER_REACTIVATE", actorLabel: admin.label, targetType: "customer_account", targetId: id });
  revalidatePath("/admin/customers");
}

// ---- Subscriptions -----------------------------------------------------------

export async function adminChangeSubscription(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const subscriptionId = String(formData.get("subscriptionId") ?? "");
  const companyId = String(formData.get("companyId") ?? "");
  const planId = String(formData.get("planId") ?? "");
  const status = String(formData.get("status") ?? "");
  const endDate = String(formData.get("endDate") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  const current = await queryOne<{ plan_id: string; status: string }>(
    `SELECT plan_id, status FROM customer_subscriptions WHERE id = $1`, [subscriptionId]
  );
  if (!current) return { error: "Subscription not found." };

  await query(
    `UPDATE customer_subscriptions SET plan_id = $1, status = $2, end_date = $3, updated_at = now() WHERE id = $4`,
    [planId || current.plan_id, status || current.status, endDate ? new Date(endDate).toISOString() : null, subscriptionId]
  );

  await query(
    `INSERT INTO subscription_history (subscription_id, event_type, from_plan_id, to_plan_id, note, performed_by)
     VALUES ($1,'OVERRIDE',$2,$3,$4,$5)`,
    [subscriptionId, current.plan_id, planId || current.plan_id, reason || "Admin override", admin.label]
  );
  await logAudit({
    action: "LIMIT_OVERRIDE", actorLabel: admin.label, companyId, targetType: "subscription",
    targetId: subscriptionId, reason: reason || "Manual admin override",
  });

  revalidatePath("/admin/customers");
  revalidatePath(`/admin/customers/${companyId}`);
  return { success: "Subscription updated." };
}

export async function extendSubscription(subscriptionId: string, days: number) {
  const admin = await requireAdmin();
  const sub = await queryOne<{ end_date: string | null; company_id: string }>(
    `SELECT end_date, company_id FROM customer_subscriptions WHERE id = $1`, [subscriptionId]
  );
  if (!sub) return;
  const base = sub.end_date ? new Date(sub.end_date) : new Date();
  const next = new Date(base.getTime() + days * 86400000);
  await query(`UPDATE customer_subscriptions SET end_date = $1, status = 'ACTIVE', updated_at = now() WHERE id = $2`, [next.toISOString(), subscriptionId]);
  await query(
    `INSERT INTO subscription_history (subscription_id, event_type, note, performed_by) VALUES ($1,'EXTENDED',$2,$3)`,
    [subscriptionId, `Extended by ${days} days to ${next.toDateString()}`, admin.label]
  );
  await logAudit({ action: "SUBSCRIPTION_EXTEND", actorLabel: admin.label, companyId: sub.company_id, targetType: "subscription", targetId: subscriptionId, reason: `+${days}d` });
  revalidatePath("/admin/customers");
}

export async function setSubscriptionStatus(subscriptionId: string, status: "ACTIVE" | "SUSPENDED") {
  const admin = await requireAdmin();
  const sub = await queryOne<{ company_id: string }>(`SELECT company_id FROM customer_subscriptions WHERE id = $1`, [subscriptionId]);
  await query(`UPDATE customer_subscriptions SET status = $1, updated_at = now() WHERE id = $2`, [status, subscriptionId]);
  await query(
    `INSERT INTO subscription_history (subscription_id, event_type, note, performed_by) VALUES ($1,$2,$3,$4)`,
    [subscriptionId, status === "SUSPENDED" ? "SUSPENDED" : "ACTIVATED", `Manually set to ${status}`, admin.label]
  );
  await logAudit({
    action: status === "SUSPENDED" ? "SUBSCRIPTION_SUSPEND" : "SUBSCRIPTION_ACTIVATE",
    actorLabel: admin.label, companyId: sub?.company_id, targetType: "subscription", targetId: subscriptionId,
  });
  revalidatePath("/admin/customers");
}
