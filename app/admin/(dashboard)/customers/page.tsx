import Link from "next/link";
import { query } from "@/lib/db";
import { Badge, Card, EmptyNote } from "@/lib/ui";
import { CustomerRowActions } from "./row-actions";

export default async function CustomersPage() {
  const rows = await query<{
    id: string; full_name: string; email: string; status: string; registered_at: string; last_login_at: string | null;
    company_id: string | null; company_name: string | null; plan_name: string | null; sub_status: string | null; end_date: string | null;
  }>(
    `SELECT ca.id, ca.full_name, ca.email, ca.status, ca.registered_at, ca.last_login_at,
            c.id AS company_id, c.company_name, p.plan_name, s.status AS sub_status, s.end_date
     FROM customer_accounts ca
     LEFT JOIN companies c ON c.customer_account_id = ca.id
     LEFT JOIN customer_subscriptions s ON s.company_id = c.id
     LEFT JOIN subscription_plans p ON p.id = s.plan_id
     ORDER BY ca.registered_at DESC`
  );

  const statusTone: Record<string, "green" | "amber" | "slate" | "red"> = {
    ACTIVE: "green", PENDING_VERIFICATION: "amber", SUSPENDED: "red",
  };
  const subTone: Record<string, "green" | "amber" | "red" | "slate"> = {
    ACTIVE: "green", TRIALING: "amber", GRACE: "amber", EXPIRED: "red", SUSPENDED: "red", CANCELLED: "slate",
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Customers &amp; Subscriptions</h1>
        <p className="text-sm text-slate-500">Every self-registered customer account, their company, and subscription status.</p>
      </div>
      <Card>
        {rows.length === 0 ? <EmptyNote>No customers yet.</EmptyNote> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
              <tr>
                <th className="px-5 py-2">Customer</th>
                <th className="px-5 py-2">Account Status</th>
                <th className="px-5 py-2">Company</th>
                <th className="px-5 py-2">Plan</th>
                <th className="px-5 py-2">Subscription</th>
                <th className="px-5 py-2">Registered</th>
                <th className="px-5 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="px-5 py-3">
                    <div className="font-medium text-slate-900">{r.full_name}</div>
                    <div className="text-xs text-slate-400">{r.email}</div>
                  </td>
                  <td className="px-5 py-3"><Badge tone={statusTone[r.status] ?? "slate"}>{r.status.replace("_", " ")}</Badge></td>
                  <td className="px-5 py-3">
                    {r.company_id ? (
                      <Link href={`/admin/customers/${r.company_id}`} className="text-indigo-600 hover:underline">{r.company_name}</Link>
                    ) : <span className="text-slate-400">— not onboarded —</span>}
                  </td>
                  <td className="px-5 py-3 text-slate-600">{r.plan_name ?? "—"}</td>
                  <td className="px-5 py-3">{r.sub_status ? <Badge tone={subTone[r.sub_status] ?? "slate"}>{r.sub_status}</Badge> : "—"}</td>
                  <td className="px-5 py-3 text-xs text-slate-400">{new Date(r.registered_at).toLocaleDateString()}</td>
                  <td className="px-5 py-3 text-right"><CustomerRowActions id={r.id} status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
