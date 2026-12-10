import { query, queryOne } from "./db";
import { platformNow } from "./clock";
import { logAudit, notify } from "./audit";

export type PlanRow = {
  id: string;
  plan_name: string;
  plan_code: string;
  plan_description: string | null;
  plan_category: "FREE" | "PAID";
  monthly_price: string;
  yearly_price: string;
  currency: string;
  billing_cycle: string;
  subscription_duration_days: number;
  max_shops: number | null;
  max_brands: number | null;
  max_monthly_bills: number | null;
  max_users: number | null;
  max_devices_per_user: number | null;
  available_modules: string[];
  trial_period_days: number | null;
  limit_behavior: "BLOCK" | "ALLOW_WITH_APPROVAL";
  status: "ACTIVE" | "INACTIVE";
  display_order: number;
};

export type SubscriptionRow = {
  id: string;
  company_id: string;
  plan_id: string;
  status: "TRIALING" | "ACTIVE" | "GRACE" | "EXPIRED" | "SUSPENDED" | "CANCELLED";
  start_date: string;
  end_date: string | null;
  grace_period_days: number;
  renewal_date: string | null;
  last_payment_status: string;
};

/** Combined view used across the app: subscription + its plan. */
export async function getCompanySubscription(companyId: string) {
  return queryOne<SubscriptionRow & { plan: PlanRow }>(
    `SELECT s.*, row_to_json(p.*) AS plan
     FROM customer_subscriptions s
     JOIN subscription_plans p ON p.id = s.plan_id
     WHERE s.company_id = $1`,
    [companyId]
  ) as Promise<(SubscriptionRow & { plan: PlanRow }) | null>;
}

/**
 * Re-evaluates one company's subscription status against the platform clock.
 * This is the single source of truth for "is this subscription expired".
 * Called on-demand (page load / API call) rather than via a cron, since the
 * prototype's time is driven by the simulated clock.
 */
export async function reconcileSubscriptionStatus(companyId: string) {
  const sub = await getCompanySubscription(companyId);
  if (!sub) return null;
  if (sub.status === "CANCELLED" || sub.status === "SUSPENDED") return sub;
  if (!sub.end_date) return sub; // open-ended (e.g. Free plan with no expiry)

  const now = await platformNow();
  const end = new Date(sub.end_date);
  const graceEnd = new Date(end.getTime() + sub.grace_period_days * 86400000);

  let nextStatus: SubscriptionRow["status"] = sub.status;
  if (now <= end) {
    nextStatus = "ACTIVE";
  } else if (now <= graceEnd) {
    nextStatus = "GRACE";
  } else {
    nextStatus = "EXPIRED";
  }

  if (nextStatus !== sub.status) {
    await query(
      `UPDATE customer_subscriptions SET status = $1, updated_at = now() WHERE id = $2`,
      [nextStatus, sub.id]
    );
    await query(
      `INSERT INTO subscription_history (subscription_id, event_type, note, performed_by)
       VALUES ($1, $2, $3, 'system')`,
      [sub.id, nextStatus === "EXPIRED" ? "EXPIRED" : nextStatus, `Auto-transitioned to ${nextStatus}`]
    );
    if (nextStatus === "EXPIRED") {
      await notify({
        companyId,
        notificationType: "EXPIRED",
        subject: "Your subscription has expired",
        body: "Renew your subscription to continue using the software.",
      });
    }
    sub.status = nextStatus;
  }

  // Expiry-warning notifications (idempotent-ish: only send once per day bucket)
  const daysRemaining = Math.ceil((end.getTime() - now.getTime()) / 86400000);
  if (nextStatus === "ACTIVE" && [7, 3, 1, 0].includes(daysRemaining)) {
    const already = await queryOne(
      `SELECT 1 FROM notification_history
       WHERE company_id = $1 AND notification_type = $2
         AND sent_at::date = $3::date`,
      [companyId, `EXPIRY_${daysRemaining}D`, now.toISOString()]
    );
    if (!already) {
      await notify({
        companyId,
        notificationType: `EXPIRY_${daysRemaining}D`,
        subject: `Your subscription expires in ${daysRemaining} day(s)`,
        body: `Your plan expires on ${end.toDateString()}. Renew to avoid interruption.`,
      });
    }
  }

  return sub;
}

export function daysRemaining(now: Date, end: Date | null) {
  if (!end) return null;
  return Math.ceil((end.getTime() - now.getTime()) / 86400000);
}

export function expiryUrgency(remaining: number | null, status: string) {
  if (status === "EXPIRED") return "expired" as const;
  if (remaining === null) return "none" as const;
  if (remaining <= 3) return "urgent" as const;
  if (remaining <= 7) return "warning" as const;
  return "normal" as const;
}

/** Current (period-aware) bill usage for a company. */
export async function getBillUsage(companyId: string, plan: PlanRow) {
  const now = await platformNow();
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));

  const row = await queryOne<{ bills_used: number }>(
    `SELECT bills_used FROM monthly_bill_counters WHERE company_id = $1 AND period_start = $2`,
    [companyId, periodStart.toISOString().slice(0, 10)]
  );
  const used = row?.bills_used ?? 0;
  return {
    used,
    max: plan.max_monthly_bills,
    unlimited: plan.max_monthly_bills === null,
    periodStart,
    periodEnd,
  };
}

/** Attempts to record a bill against the company's monthly allowance. */
export async function tryCreateBill(opts: {
  companyId: string;
  shopId?: string | null;
  docType: "SALES_INVOICE" | "POS_RECEIPT" | "SALES_RETURN";
  amount: number;
  overrideReason?: string;
  actorLabel: string;
}) {
  const sub = await reconcileSubscriptionStatus(opts.companyId);
  if (!sub) throw new Error("No subscription found for company");
  const plan = sub.plan;

  if (sub.status === "EXPIRED" || sub.status === "SUSPENDED") {
    return { ok: false as const, reason: "SUBSCRIPTION_NOT_ACTIVE" as const };
  }

  // Sales returns don't count against the bill allowance by default.
  const countsAgainstLimit = opts.docType !== "SALES_RETURN";
  const usage = await getBillUsage(opts.companyId, plan);

  if (countsAgainstLimit && !usage.unlimited && usage.used >= (usage.max ?? 0)) {
    if (plan.limit_behavior === "ALLOW_WITH_APPROVAL" && opts.overrideReason) {
      await logAudit({
        action: "LIMIT_OVERRIDE",
        actorLabel: opts.actorLabel,
        companyId: opts.companyId,
        targetType: "bill_limit",
        reason: opts.overrideReason,
      });
    } else {
      await notify({
        companyId: opts.companyId,
        notificationType: "BILL_LIMIT",
        subject: "Monthly billing limit reached",
        body: "You have reached your monthly billing limit. Upgrade your plan to continue generating bills.",
      });
      await logAudit({
        action: "BILL_BLOCKED",
        actorLabel: opts.actorLabel,
        companyId: opts.companyId,
        reason: "Monthly bill limit reached",
      });
      return {
        ok: false as const,
        reason: "BILL_LIMIT_REACHED" as const,
        used: usage.used,
        max: usage.max,
      };
    }
  }

  const bill = await queryOne<{ id: string }>(
    `INSERT INTO bills (company_id, shop_id, doc_type, status, amount, counted_against_limit)
     VALUES ($1, $2, $3, 'POSTED', $4, $5) RETURNING id`,
    [opts.companyId, opts.shopId ?? null, opts.docType, opts.amount, countsAgainstLimit]
  );

  if (countsAgainstLimit) {
    await query(
      `INSERT INTO monthly_bill_counters (company_id, period_start, period_end, bills_used)
       VALUES ($1, $2, $3, 1)
       ON CONFLICT (company_id, period_start)
       DO UPDATE SET bills_used = monthly_bill_counters.bills_used + 1`,
      [opts.companyId, usage.periodStart.toISOString().slice(0, 10), usage.periodEnd.toISOString().slice(0, 10)]
    );
  }

  await logAudit({
    action: "BILL_CREATE",
    actorLabel: opts.actorLabel,
    companyId: opts.companyId,
    targetType: "bill",
    targetId: bill?.id,
  });

  return { ok: true as const, billId: bill?.id };
}

/** Checks (without creating) whether a new user may be added. */
export async function getUserUsage(companyId: string, plan: PlanRow) {
  const row = await queryOne<{ count: string }>(
    `SELECT count(*) FROM app_users WHERE company_id = $1 AND status = 'ACTIVE'`,
    [companyId]
  );
  const used = Number(row?.count ?? 0);
  return { used, max: plan.max_users, unlimited: plan.max_users === null };
}

/** Checks active (non-revoked) device sessions for one user. */
export async function getDeviceUsage(userId: string, plan: PlanRow) {
  const row = await queryOne<{ count: string }>(
    `SELECT count(*) FROM device_sessions WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );
  const used = Number(row?.count ?? 0);
  return { used, max: plan.max_devices_per_user, unlimited: plan.max_devices_per_user === null };
}

export async function getShopUsage(companyId: string, plan: PlanRow) {
  const row = await queryOne<{ count: string }>(
    `SELECT count(*) FROM shops s JOIN brands b ON b.id = s.brand_id WHERE b.company_id = $1`,
    [companyId]
  );
  const used = Number(row?.count ?? 0);
  return { used, max: plan.max_shops, unlimited: plan.max_shops === null };
}

export async function getBrandUsage(companyId: string, plan: PlanRow) {
  const row = await queryOne<{ count: string }>(
    `SELECT count(*) FROM brands WHERE company_id = $1`,
    [companyId]
  );
  const used = Number(row?.count ?? 0);
  return { used, max: plan.max_brands, unlimited: plan.max_brands === null };
}
