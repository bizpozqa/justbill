import Link from "next/link";
import { query } from "@/lib/db";
import { Badge, Card, CardHeader, EmptyNote } from "@/lib/ui";

export default async function CompaniesPage() {
  const companies = await query<{
    id: string; company_name: string; country: string | null; created_at: string;
    brand_count: string; shop_count: string; user_count: string; plan_name: string | null;
  }>(
    `SELECT c.id, c.company_name, c.country, c.created_at,
            (SELECT count(*) FROM brands b WHERE b.company_id = c.id) AS brand_count,
            (SELECT count(*) FROM shops s JOIN brands b ON b.id = s.brand_id WHERE b.company_id = c.id) AS shop_count,
            (SELECT count(*) FROM app_users u WHERE u.company_id = c.id AND u.status = 'ACTIVE') AS user_count,
            p.plan_name
     FROM companies c
     LEFT JOIN customer_subscriptions s ON s.company_id = c.id
     LEFT JOIN subscription_plans p ON p.id = s.plan_id
     ORDER BY c.created_at DESC`
  );

  const groupLogins = await query<{ id: string; full_name: string; username: string; company_name: string; brand_count: string; shop_count: string }>(
    `SELECT u.id, u.full_name, u.username, c.company_name,
            (SELECT count(*) FROM user_brand_assignments uba WHERE uba.user_id = u.id) AS brand_count,
            (SELECT count(*) FROM user_shop_assignments usa WHERE usa.user_id = u.id) AS shop_count
     FROM app_users u JOIN companies c ON c.id = u.company_id
     WHERE u.is_group_login = true OR u.role = 'GROUP_LOGIN'`
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Companies, Brands &amp; Shops</h1>
        <p className="text-sm text-slate-500">
          SaaS Platform → Customer Account → Company → Brands → Shops / Branches → Store Administrators → Employees
        </p>
      </div>

      <Card>
        <CardHeader title="Companies" />
        {companies.length === 0 ? <EmptyNote>No companies yet.</EmptyNote> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
              <tr><th className="px-5 py-2">Company</th><th className="px-5 py-2">Plan</th><th className="px-5 py-2">Brands</th><th className="px-5 py-2">Shops</th><th className="px-5 py-2">Users</th><th className="px-5 py-2">Created</th></tr>
            </thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.id} className="border-t border-slate-100">
                  <td className="px-5 py-2.5">
                    <Link href={`/admin/customers/${c.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{c.company_name}</Link>
                    <div className="text-xs text-slate-400">{c.country}</div>
                  </td>
                  <td className="px-5 py-2.5"><Badge tone="indigo">{c.plan_name ?? "—"}</Badge></td>
                  <td className="px-5 py-2.5">{c.brand_count}</td>
                  <td className="px-5 py-2.5">{c.shop_count}</td>
                  <td className="px-5 py-2.5">{c.user_count}</td>
                  <td className="px-5 py-2.5 text-xs text-slate-400">{new Date(c.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card>
        <CardHeader title="Group Logins" subtitle="Users who can access multiple assigned brands and shops" />
        {groupLogins.length === 0 ? <EmptyNote>No group logins configured yet.</EmptyNote> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
              <tr><th className="px-5 py-2">User</th><th className="px-5 py-2">Company</th><th className="px-5 py-2">Assigned Brands</th><th className="px-5 py-2">Assigned Shops</th></tr>
            </thead>
            <tbody>
              {groupLogins.map((g) => (
                <tr key={g.id} className="border-t border-slate-100">
                  <td className="px-5 py-2.5">{g.full_name} <span className="text-xs text-slate-400">({g.username})</span></td>
                  <td className="px-5 py-2.5 text-slate-500">{g.company_name}</td>
                  <td className="px-5 py-2.5">{g.brand_count}</td>
                  <td className="px-5 py-2.5">{g.shop_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
