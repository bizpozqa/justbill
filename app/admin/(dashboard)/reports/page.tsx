import { query } from "@/lib/db";
import { Card, CardHeader, EmptyNote, Badge } from "@/lib/ui";

export default async function ReportsPage() {
  const planRevenue = await query<{ plan_name: string; monthly_price: string; subscribers: string }>(
    `SELECT p.plan_name, p.monthly_price, count(s.id) AS subscribers
     FROM subscription_plans p LEFT JOIN customer_subscriptions s ON s.plan_id = p.id
     GROUP BY p.plan_name, p.monthly_price, p.display_order ORDER BY p.display_order`
  );

  const billsByCompany = await query<{ company_name: string; bills_used: string; max_monthly_bills: number | null; plan_name: string }>(
    `SELECT c.company_name, coalesce(mbc.bills_used, 0) AS bills_used, p.max_monthly_bills, p.plan_name
     FROM companies c
     JOIN customer_subscriptions s ON s.company_id = c.id
     JOIN subscription_plans p ON p.id = s.plan_id
     LEFT JOIN monthly_bill_counters mbc ON mbc.company_id = c.id AND mbc.period_start = date_trunc('month', now())::date
     ORDER BY bills_used DESC`
  );

  const usersByPlan = await query<{ plan_name: string; total_users: string }>(
    `SELECT p.plan_name, count(u.id) AS total_users
     FROM subscription_plans p
     JOIN customer_subscriptions s ON s.plan_id = p.id
     JOIN app_users u ON u.company_id = s.company_id AND u.status = 'ACTIVE'
     GROUP BY p.plan_name ORDER BY total_users DESC`
  );

  const estMonthlyRevenue = planRevenue.reduce((sum, r) => sum + Number(r.monthly_price) * Number(r.subscribers), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Centralized Reports</h1>
        <p className="text-sm text-slate-500">Consolidated across every customer, company and plan.</p>
      </div>

      <Card className="p-5">
        <p className="text-xs font-medium text-slate-500">Estimated Monthly Recurring Revenue</p>
        <p className="mt-1 text-2xl font-semibold text-slate-900">${estMonthlyRevenue.toFixed(2)}</p>
      </Card>

      <Card>
        <CardHeader title="Plan-Wise Customer Distribution & Revenue" />
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
            <tr><th className="px-5 py-2">Plan</th><th className="px-5 py-2">Price / mo</th><th className="px-5 py-2">Subscribers</th></tr>
          </thead>
          <tbody>
            {planRevenue.map((p, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="px-5 py-2.5">{p.plan_name}</td>
                <td className="px-5 py-2.5">${p.monthly_price}</td>
                <td className="px-5 py-2.5">{p.subscribers}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card>
        <CardHeader title="Monthly Bill Consumption by Company" />
        {billsByCompany.length === 0 ? <EmptyNote>No bills posted yet.</EmptyNote> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
              <tr><th className="px-5 py-2">Company</th><th className="px-5 py-2">Plan</th><th className="px-5 py-2">Used / Allowed</th></tr>
            </thead>
            <tbody>
              {billsByCompany.map((b, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="px-5 py-2.5">{b.company_name}</td>
                  <td className="px-5 py-2.5"><Badge tone="indigo">{b.plan_name}</Badge></td>
                  <td className="px-5 py-2.5">{b.bills_used} / {b.max_monthly_bills ?? "∞"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card>
        <CardHeader title="User Consumption by Plan" />
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
            <tr><th className="px-5 py-2">Plan</th><th className="px-5 py-2">Active Users</th></tr>
          </thead>
          <tbody>
            {usersByPlan.map((u, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="px-5 py-2.5">{u.plan_name}</td>
                <td className="px-5 py-2.5">{u.total_users}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
