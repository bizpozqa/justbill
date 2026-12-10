"use server";

import { revalidatePath } from "next/cache";
import { requireCompanyContext } from "@/lib/company-session";
import { query, queryOne } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import {
  tryCreateBill, reconcileSubscriptionStatus, getCompanySubscription, getUserUsage,
} from "@/lib/subscription-engine";

export type ActionResult = { error?: string; success?: string } | undefined;

export async function postBill(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireCompanyContext();
  if (!ctx) return { error: "Not signed in." };

  const amount = Number(formData.get("amount") ?? 0);
  const docType = String(formData.get("docType") ?? "SALES_INVOICE") as "SALES_INVOICE" | "POS_RECEIPT" | "SALES_RETURN";

  const sub = await reconcileSubscriptionStatus(ctx.company.id);
  if (sub?.status === "EXPIRED" || sub?.status === "SUSPENDED") {
    return { error: `Your subscription has expired on ${sub.end_date ? new Date(sub.end_date).toDateString() : ""}. Renew your subscription to continue using the software.` };
  }

  const result = await tryCreateBill({
    companyId: ctx.company.id,
    docType,
    amount: isNaN(amount) ? 0 : amount,
    actorLabel: ctx.actor.label,
  });

  revalidatePath("/dashboard/pos");
  revalidatePath("/dashboard");

  if (!result.ok) {
    if (result.reason === "BILL_LIMIT_REACHED") {
      return { error: `You have reached your monthly billing limit (${result.used}/${result.max}). Upgrade your plan to continue generating bills.` };
    }
    return { error: "Your subscription is not active." };
  }
  return { success: "Bill posted successfully." };
}

export async function createCompanyUser(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireCompanyContext();
  if (!ctx) return { error: "Not signed in." };

  const fullName = String(formData.get("fullName") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim() || null;
  const role = String(formData.get("role") ?? "EMPLOYEE");

  if (!fullName || !username) return { error: "Name and username are required." };

  const full = await getCompanySubscription(ctx.company.id);
  const plan = full!.plan;
  const usage = await getUserUsage(ctx.company.id, plan);

  if (!usage.unlimited && usage.used >= (usage.max ?? 0)) {
    return {
      error: "You have reached the maximum number of users allowed in your current plan. Upgrade your subscription to add more users.",
    };
  }

  const existing = await queryOne(`SELECT id FROM app_users WHERE company_id = $1 AND username = $2`, [ctx.company.id, username]);
  if (existing) return { error: "That username is already taken in your company." };

  const user = await queryOne<{ id: string }>(
    `INSERT INTO app_users (company_id, full_name, username, email, password_hash, role, status)
     VALUES ($1,$2,$3,$4,$5,$6,'ACTIVE') RETURNING id`,
    [ctx.company.id, fullName, username, email, await hashPassword("Welcome@123"), role]
  );
  await logAudit({ action: "USER_CREATE", actorLabel: ctx.actor.label, companyId: ctx.company.id, targetType: "app_user", targetId: user!.id });

  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard");
  return { success: `User created. Temporary password: Welcome@123` };
}

export async function suspendCompanyUser(userId: string) {
  const ctx = await requireCompanyContext();
  if (!ctx) return;
  await query(`UPDATE app_users SET status = 'SUSPENDED' WHERE id = $1 AND company_id = $2`, [userId, ctx.company.id]);
  await logAudit({ action: "USER_SUSPEND", actorLabel: ctx.actor.label, companyId: ctx.company.id, targetType: "app_user", targetId: userId });
  revalidatePath("/dashboard/users");
}

export async function reactivateCompanyUser(userId: string) {
  const ctx = await requireCompanyContext();
  if (!ctx) return;
  await query(`UPDATE app_users SET status = 'ACTIVE' WHERE id = $1 AND company_id = $2`, [userId, ctx.company.id]);
  await logAudit({ action: "USER_REACTIVATE", actorLabel: ctx.actor.label, companyId: ctx.company.id, targetType: "app_user", targetId: userId });
  revalidatePath("/dashboard/users");
}

export async function revokeDeviceSession(sessionId: string) {
  const ctx = await requireCompanyContext();
  if (!ctx) return;
  await query(`UPDATE device_sessions SET revoked_at = now(), revoked_by = $1 WHERE id = $2`, [ctx.actor.label, sessionId]);
  await logAudit({ action: "SESSION_REVOKE", actorLabel: ctx.actor.label, companyId: ctx.company.id, targetType: "device_session", targetId: sessionId });
  revalidatePath("/dashboard/sessions");
}

export async function requestUpgrade(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireCompanyContext();
  if (!ctx) return { error: "Not signed in." };
  const toPlanId = String(formData.get("planId") ?? "");
  if (!toPlanId) return { error: "Choose a plan." };

  const current = await getCompanySubscription(ctx.company.id);
  if (!current) return { error: "No current subscription." };

  await query(
    `UPDATE customer_subscriptions SET plan_id = $1, status = 'ACTIVE', updated_at = now() WHERE id = $2`,
    [toPlanId, current.id]
  );
  await query(
    `INSERT INTO subscription_history (subscription_id, event_type, from_plan_id, to_plan_id, note, performed_by)
     VALUES ($1,'PLAN_CHANGED',$2,$3,'Self-service upgrade',$4)`,
    [current.id, current.plan_id, toPlanId, ctx.actor.label]
  );
  await query(
    `INSERT INTO upgrade_requests (company_id, from_plan_id, to_plan_id, reason, status)
     VALUES ($1,$2,$3,'Self-service upgrade','COMPLETED')`,
    [ctx.company.id, current.plan_id, toPlanId]
  );
  await logAudit({ action: "SUBSCRIPTION_CHANGE", actorLabel: ctx.actor.label, companyId: ctx.company.id, targetType: "subscription", targetId: current.id });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/upgrade");
  return { success: "Your plan has been upgraded." };
}
