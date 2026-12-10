import { redirect } from "next/navigation";
import { requireCompanyContext } from "@/lib/company-session";
import { getCompanySubscription } from "@/lib/subscription-engine";
import { query } from "@/lib/db";
import { Card, CardHeader, Badge } from "@/lib/ui";
import { UpgradeButton } from "./upgrade-form";
import type { PlanRow } from "@/lib/subscription-engine";

function fmt(n: number | null) {
  return n === null ? "Unlimited" : n.toLocaleString();
}

export default async function UpgradePage() {
  const ctx = await requireCompanyContext();
  if (!ctx) redirect("/login");

  const current = await getCompanySubscription(ctx.company.id);
  const plans = await query<PlanRow>(`SELECT * FROM subscription_plans WHERE status = 'ACTIVE' ORDER BY display_order`);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Upgrade Subscription</h1>
        <p className="text-sm text-slate-500">Compare plans and switch instantly (simulated payment).</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => {
          const isCurrent = current?.plan_id === p.id;
          return (
            <Card key={p.id} className={isCurrent ? "border-indigo-400 ring-1 ring-indigo-200" : ""}>
              <CardHeader
                title={p.plan_name}
                subtitle={p.plan_category === "FREE" ? "Free forever" : `$${p.monthly_price}/mo · $${p.yearly_price}/yr`}
                action={isCurrent ? <Badge tone="indigo">Current</Badge> : undefined}
              />
              <div className="space-y-1.5 px-5 py-4 text-xs text-slate-600">
                <p>Bills / month: <strong>{fmt(p.max_monthly_bills)}</strong></p>
                <p>Users: <strong>{fmt(p.max_users)}</strong></p>
                <p>Devices / user: <strong>{fmt(p.max_devices_per_user)}</strong></p>
                <p>Shops: <strong>{fmt(p.max_shops)}</strong></p>
                <p>Brands: <strong>{fmt(p.max_brands)}</strong></p>
              </div>
              <div className="px-5 pb-4">
                {isCurrent ? (
                  <span className="block rounded-lg bg-slate-100 py-2 text-center text-xs text-slate-400">Current plan</span>
                ) : (
                  <UpgradeButton planId={p.id} label={p.plan_category === "FREE" ? "Downgrade to Free" : "Upgrade"} />
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
