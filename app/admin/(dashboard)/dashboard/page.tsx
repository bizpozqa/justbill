import { query } from "@/lib/db";
import { StatCard, Card, CardHeader, Badge, EmptyNote } from "@/lib/ui";
import { DistributionChart, RegistrationsChart } from "./charts";

export default async function AdminDashboardPage() {
  const [
    totalCustomers, verified, unverified, freeCount, paidCount,
    activeSubs, expiredSubs, expiringSoon,
    totalCompanies, totalBrands, totalShops, totalUsers,
    monthlyBills, activeDevices,
  ] = await Promise.all([
    query<{ count: string }>(`SELECT count(*) FROM customer_accounts`),
    query<{ count: string }>(`SELECT count(*) FROM customer_accounts WHERE status = 'ACTIVE'`),
    query<{ count: string }>(`SELECT count(*) FROM customer_accounts WHERE status = 'PENDING_VERIFICATION'`),
    query<{ count: string }>(`SELECT count(*) FROM customer_subscriptions s JOIN subscription_plans p ON p.id = s.plan_id WHERE p.plan_category = 'FREE'`),
    query<{ count: string }>(`SELECT count(*) FROM customer_subscriptions s JOIN subscription_plans p ON p.id = s.plan_id WHERE p.plan_category = 'PAID'`),
    query<{ count: string }>(`SELECT count(*) FROM customer_subscriptions WHERE status = 'ACTIVE'`),
    query<{ count: string }>(`SELECT count(*) FROM customer_subscriptions WHERE status = 'EXPIRED'`),
    query<{ count: string }>(`SELECT count(*) FROM customer_subscriptions WHERE end_date IS NOT NULL AND end_date > now() AND end_date < now() + interval '7 days'`),
    query<{ count: string }>(`SELECT count(*) FROM companies`),
    query<{ count: string }>(`SELECT count(*) FROM brands`),
    query<{ count: string }>(`SELECT count(*) FROM shops`),
    query<{ count: string }>(`SELECT count(*) FROM app_users WHERE status = 'ACTIVE'`),
    query<{ count: string }>(`SELECT count(*) FROM bills WHERE created_at > date_trunc('month', now())`),
    query<{ count: string }>(`SELECT count(*) FROM device_sessions WHERE revoked_at IS NULL`),
  ]);

  const planDistribution = await query<{ plan_name: string; count: string }>(
    `SELECT p.plan_name, count(*) FROM customer_subscriptions s JOIN subscription_plans p ON p.id = s.plan_id GROUP BY p.plan_name ORDER BY count(*) DESC`
  );

  const registrations = await query<{ day: string; count: string }>(
    `SELECT to_char(registered_at, 'YYYY-MM-DD') AS day, count(*)
     FROM customer_accounts GROUP BY day ORDER BY day`
  );

  const recent = await query<{
    action: string; actor_label: string; reason: string | null; created_at: string;
  }>(`SELECT action, actor_label, reason, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 12`);

  const n = (rows: { count: string }[]) => Number(rows[0]?.count ?? 0);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-slate-900">Platform Overview</h1>

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Total Customers" value={n(totalCustomers)} />
        <StatCard label="Verified" value={n(verified)} />
        <StatCard label="Unverified" value={n(unverified)} />
        <StatCard label="Free Plan" value={n(freeCount)} />
        <StatCard label="Paid Plan" value={n(paidCount)} />
        <StatCard label="Active Subscriptions" value={n(activeSubs)} />
        <StatCard label="Expired Subscriptions" value={n(expiredSubs)} />
        <StatCard label="Expiring in 7 Days" value={n(expiringSoon)} />
        <StatCard label="Total Companies" value={n(totalCompanies)} />
        <StatCard label="Total Brands" value={n(totalBrands)} />
        <StatCard label="Total Shops" value={n(totalShops)} />
        <StatCard label="Total Users" value={n(totalUsers)} />
        <StatCard label="Bills This Month" value={n(monthlyBills)} />
        <StatCard label="Active Devices" value={n(activeDevices)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Plan-Wise Customer Distribution" />
          <div className="px-5 py-4">
            <DistributionChart data={planDistribution.map((p) => ({ name: p.plan_name, value: Number(p.count) }))} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Monthly New Registrations" />
          <div className="px-5 py-4">
            <RegistrationsChart data={registrations.map((r) => ({ day: r.day, count: Number(r.count) }))} />
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Recent Activity" />
        {recent.length === 0 ? <EmptyNote>No activity yet.</EmptyNote> : (
          <ul className="divide-y divide-slate-100">
            {recent.map((r, i) => (
              <li key={i} className="flex items-center justify-between px-5 py-3 text-sm">
                <div>
                  <Badge tone="indigo">{r.action}</Badge>
                  <span className="ml-2 text-slate-600">{r.actor_label}</span>
                  {r.reason && <span className="ml-2 text-slate-400">— {r.reason}</span>}
                </div>
                <span className="text-xs text-slate-400">{new Date(r.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
