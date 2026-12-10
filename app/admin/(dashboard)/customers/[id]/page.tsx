import { notFound } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { getCompanySubscription, getBillUsage, getUserUsage, getShopUsage, reconcileSubscriptionStatus } from "@/lib/subscription-engine";
import { Badge, Card, CardHeader, ProgressBar, EmptyNote } from "@/lib/ui";
import type { PlanRow } from "@/lib/subscription-engine";
import { OverrideForm } from "./override-form";
import { ExtendButtons } from "./extend-button";

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: companyId } = await params;

  const company = await queryOne<{
    id: string; company_name: string; country: string | null; created_at: string;
    customer_account_id: string; full_name: string; email: string; mobile_number: string | null; account_status: string;
  }>(
    `SELECT c.id, c.company_name, c.country, c.created_at, c.customer_account_id,
            ca.full_name, ca.email, ca.mobile_number, ca.status AS account_status
     FROM companies c JOIN customer_accounts ca ON ca.id = c.customer_account_id
     WHERE c.id = $1`,
    [companyId]
  );
  if (!company) notFound();

  await reconcileSubscriptionStatus(companyId);
  const sub = await getCompanySubscription(companyId);
  const plans = await query<PlanRow>(`SELECT * FROM subscription_plans ORDER BY display_order`);

  const [bills, users, shops] = sub ? await Promise.all([
    getBillUsage(companyId, sub.plan), getUserUsage(companyId, sub.plan), getShopUsage(companyId, sub.plan),
  ]) : [null, null, null];

  const history = await query<{ event_type: string; note: string | null; performed_by: string | null; created_at: string }>(
    `SELECT event_type, note, performed_by, created_at FROM subscription_history
     WHERE subscription_id = $1 ORDER BY created_at DESC`,
    [sub?.id ?? ""]
  );

  const payments = await query<{ amount: string; status: string; method: string; created_at: string }>(
    `SELECT amount, status, method, created_at FROM payment_records WHERE company_id = $1 ORDER BY created_at DESC`,
    [companyId]
  );

  const brandsAndShops = await query<{ brand_name: string; shop_name: string }>(
    `SELECT b.brand_name, s.shop_name FROM brands b JOIN shops s ON s.brand_id = b.id WHERE b.company_id = $1`,
    [companyId]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">{company.company_name}</h1>
        <p className="text-sm text-slate-500">{company.full_name} · {company.email} · {company.mobile_number}</p>
      </div>

      {sub && (
        <Card>
          <CardHeader
            title={`Subscription Profile — ${sub.plan.plan_name}`}
            action={<Badge tone={sub.status === "EXPIRED" ? "red" : sub.status === "ACTIVE" ? "green" : "amber"}>{sub.status}</Badge>}
          />
          <div className="grid gap-4 px-5 py-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-slate-500">Start Date</p>
              <p className="text-sm font-medium">{new Date(sub.start_date).toDateString()}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Expiry Date</p>
              <p className="text-sm font-medium">{sub.end_date ? new Date(sub.end_date).toDateString() : "No expiry"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Last Payment Status</p>
              <p className="text-sm font-medium">{sub.last_payment_status}</p>
            </div>
          </div>
          {bills && users && shops && (
            <div className="grid gap-4 px-5 pb-4 sm:grid-cols-3">
              <div>
                <div className="flex justify-between text-xs text-slate-500"><span>Bills</span><span>{bills.unlimited ? `${bills.used}/∞` : `${bills.used}/${bills.max}`}</span></div>
                <ProgressBar used={bills.used} max={bills.max} unlimited={bills.unlimited} />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500"><span>Users</span><span>{users.unlimited ? `${users.used}/∞` : `${users.used}/${users.max}`}</span></div>
                <ProgressBar used={users.used} max={users.max} unlimited={users.unlimited} />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500"><span>Shops</span><span>{shops.unlimited ? `${shops.used}/∞` : `${shops.used}/${shops.max}`}</span></div>
                <ProgressBar used={shops.used} max={shops.max} unlimited={shops.unlimited} />
              </div>
            </div>
          )}
          <div className="border-t border-slate-100 px-5 py-4">
            <ExtendButtons subscriptionId={sub.id} status={sub.status} />
          </div>
        </Card>
      )}

      {sub && (
        <Card>
          <CardHeader title="Manual Override" subtitle="Change plan, status, or expiry directly. Reason is mandatory and logged to the audit trail." />
          <div className="px-5 py-4">
            <OverrideForm
              subscriptionId={sub.id} companyId={companyId} currentPlanId={sub.plan_id}
              currentStatus={sub.status} currentEndDate={sub.end_date} plans={plans}
            />
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Brands & Shops" />
          {brandsAndShops.length === 0 ? <EmptyNote>None yet.</EmptyNote> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {brandsAndShops.map((b, i) => (
                <li key={i} className="px-5 py-2.5">{b.brand_name} — {b.shop_name}</li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Subscription History" />
          {history.length === 0 ? <EmptyNote>No history yet.</EmptyNote> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {history.map((h, i) => (
                <li key={i} className="px-5 py-2.5">
                  <Badge tone="indigo">{h.event_type}</Badge>
                  <span className="ml-2 text-slate-600">{h.note}</span>
                  <div className="text-xs text-slate-400">{h.performed_by} · {new Date(h.created_at).toLocaleString()}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Payment Records" />
        {payments.length === 0 ? <EmptyNote>No payments recorded (Free plan or no billing yet).</EmptyNote> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
              <tr><th className="px-5 py-2">Amount</th><th className="px-5 py-2">Status</th><th className="px-5 py-2">Method</th><th className="px-5 py-2">Date</th></tr>
            </thead>
            <tbody>
              {payments.map((p, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="px-5 py-2.5">${p.amount}</td>
                  <td className="px-5 py-2.5"><Badge tone={p.status === "PAID" ? "green" : "amber"}>{p.status}</Badge></td>
                  <td className="px-5 py-2.5 text-slate-500">{p.method}</td>
                  <td className="px-5 py-2.5 text-slate-500">{new Date(p.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
