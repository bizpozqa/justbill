import Link from "next/link";
import { Badge, Button, ProgressBar } from "@/lib/ui";
import {
  getCompanySubscription, reconcileSubscriptionStatus, daysRemaining, expiryUrgency,
  getBillUsage, getUserUsage, getShopUsage,
} from "@/lib/subscription-engine";
import { platformNow } from "@/lib/clock";

const urgencyTone = {
  expired: "red",
  urgent: "red",
  warning: "amber",
  normal: "green",
  none: "indigo",
} as const;

export async function SubscriptionWidget({ companyId, compact = false }: { companyId: string; compact?: boolean }) {
  const sub = await reconcileSubscriptionStatus(companyId);
  if (!sub) return null;
  const full = await getCompanySubscription(companyId);
  const plan = full!.plan;
  const now = await platformNow();
  const remaining = daysRemaining(now, sub.end_date ? new Date(sub.end_date) : null);
  const urgency = expiryUrgency(remaining, sub.status);

  const [bills, users, shops] = await Promise.all([
    getBillUsage(companyId, plan),
    getUserUsage(companyId, plan),
    getShopUsage(companyId, plan),
  ]);

  return (
    <div className={`rounded-xl border p-4 ${sub.status === "EXPIRED" ? "border-rose-300 bg-rose-50" : "border-slate-200 bg-white"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">Current Plan: {plan.plan_name.toUpperCase()}</span>
          <Badge tone={urgencyTone[urgency]}>
            {sub.status === "EXPIRED" ? "EXPIRED" : sub.end_date ? `${remaining} day(s) left` : "No expiry"}
          </Badge>
        </div>
        {!compact && (
          <Link href="/dashboard/upgrade"><Button size="sm">Upgrade Plan</Button></Link>
        )}
      </div>

      {sub.status === "EXPIRED" ? (
        <div className="mt-3 rounded-lg bg-rose-100 px-3 py-2 text-sm text-rose-800">
          Your subscription has expired. Renew your subscription to continue using the software.
        </div>
      ) : (
        <p className="mt-1 text-xs text-slate-500">
          {sub.end_date ? `Subscription Expiry: ${new Date(sub.end_date).toDateString()}` : "This plan has no expiry date."}
        </p>
      )}

      {!compact && (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <div className="flex justify-between text-xs text-slate-500"><span>Bills Used</span><span>{bills.unlimited ? `${bills.used} / ∞` : `${bills.used} / ${bills.max}`}</span></div>
            <ProgressBar used={bills.used} max={bills.max} unlimited={bills.unlimited} />
          </div>
          <div>
            <div className="flex justify-between text-xs text-slate-500"><span>Users</span><span>{users.unlimited ? `${users.used} / ∞` : `${users.used} / ${users.max}`}</span></div>
            <ProgressBar used={users.used} max={users.max} unlimited={users.unlimited} />
          </div>
          <div>
            <div className="flex justify-between text-xs text-slate-500"><span>Shops</span><span>{shops.unlimited ? `${shops.used} / ∞` : `${shops.used} / ${shops.max}`}</span></div>
            <ProgressBar used={shops.used} max={shops.max} unlimited={shops.unlimited} />
          </div>
        </div>
      )}
    </div>
  );
}
