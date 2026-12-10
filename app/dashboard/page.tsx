import { redirect } from "next/navigation";
import { requireCompanyContext } from "@/lib/company-session";
import { SubscriptionWidget } from "@/lib/subscription-widget";
import { Card, CardHeader, StatCard } from "@/lib/ui";
import { query } from "@/lib/db";

export default async function DashboardOverview() {
  const ctx = await requireCompanyContext();
  if (!ctx) redirect("/login");

  const [shops, brands, users] = await Promise.all([
    query<{ count: string }>(`SELECT count(*) FROM shops s JOIN brands b ON b.id = s.brand_id WHERE b.company_id = $1`, [ctx.company.id]),
    query<{ count: string }>(`SELECT count(*) FROM brands WHERE company_id = $1`, [ctx.company.id]),
    query<{ count: string }>(`SELECT count(*) FROM app_users WHERE company_id = $1 AND status = 'ACTIVE'`, [ctx.company.id]),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Welcome back, {ctx.actor.label}</h1>
        <p className="text-sm text-slate-500">{ctx.company.company_name} — Company Dashboard</p>
      </div>

      <SubscriptionWidget companyId={ctx.company.id} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Brands" value={brands[0]?.count ?? 0} />
        <StatCard label="Shops" value={shops[0]?.count ?? 0} />
        <StatCard label="Active Users" value={users[0]?.count ?? 0} />
      </div>

      <Card>
        <CardHeader title="What to try in this prototype" subtitle="Demonstrates the Phase 1 subscription behaviors" />
        <ul className="space-y-2 px-5 py-4 text-sm text-slate-600">
          <li>• Go to <strong>POS (mock)</strong> and post bills until you hit the monthly bill limit.</li>
          <li>• Go to <strong>Users</strong> and add team members until you hit the plan&apos;s user limit.</li>
          <li>• Sign in from a second browser/incognito window to see the device login limit in action.</li>
          <li>• Ask the Super Admin to advance the simulated clock to watch this subscription expire.</li>
        </ul>
      </Card>
    </div>
  );
}
