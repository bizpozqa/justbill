import Link from "next/link";
import { query } from "@/lib/db";
import { Badge, Button, Card, CardHeader, EmptyNote } from "@/lib/ui";
import type { PlanRow } from "@/lib/subscription-engine";
import { PlanRowActions } from "./row-actions";

function fmt(n: number | null) {
  return n === null ? "Unlimited" : n;
}

export default async function PlansPage() {
  const plans = await query<PlanRow & { subscriber_count: string }>(
    `SELECT p.*, (SELECT count(*) FROM customer_subscriptions s WHERE s.plan_id = p.id) AS subscriber_count
     FROM subscription_plans p ORDER BY display_order`
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Subscription Plans</h1>
          <p className="text-sm text-slate-500">Create and configure Free and Paid plans — limits apply platform-wide without a code change.</p>
        </div>
        <Link href="/admin/plans/new"><Button>New Plan</Button></Link>
      </div>

      <Card>
        {plans.length === 0 ? <EmptyNote>No plans configured yet.</EmptyNote> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
              <tr>
                <th className="px-5 py-2">Plan</th>
                <th className="px-5 py-2">Price</th>
                <th className="px-5 py-2">Bills</th>
                <th className="px-5 py-2">Users</th>
                <th className="px-5 py-2">Devices</th>
                <th className="px-5 py-2">Shops</th>
                <th className="px-5 py-2">Subscribers</th>
                <th className="px-5 py-2">Status</th>
                <th className="px-5 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="px-5 py-3">
                    <Link href={`/admin/plans/${p.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{p.plan_name}</Link>
                    <div className="text-xs text-slate-400">{p.plan_code}</div>
                  </td>
                  <td className="px-5 py-3 text-slate-600">{p.plan_category === "FREE" ? "Free" : `$${p.monthly_price}/mo`}</td>
                  <td className="px-5 py-3 text-slate-600">{fmt(p.max_monthly_bills)}</td>
                  <td className="px-5 py-3 text-slate-600">{fmt(p.max_users)}</td>
                  <td className="px-5 py-3 text-slate-600">{fmt(p.max_devices_per_user)}</td>
                  <td className="px-5 py-3 text-slate-600">{fmt(p.max_shops)}</td>
                  <td className="px-5 py-3 text-slate-600">{p.subscriber_count}</td>
                  <td className="px-5 py-3"><Badge tone={p.status === "ACTIVE" ? "green" : "slate"}>{p.status}</Badge></td>
                  <td className="px-5 py-3"><PlanRowActions id={p.id} status={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
