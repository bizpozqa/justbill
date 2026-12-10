import { redirect } from "next/navigation";
import { requireCompanyContext } from "@/lib/company-session";
import { query } from "@/lib/db";
import { Badge, Card, CardHeader, EmptyNote } from "@/lib/ui";
import { RevokeButton } from "./revoke-button";

export default async function SessionsPage() {
  const ctx = await requireCompanyContext();
  if (!ctx) redirect("/login");

  const sessions = await query<{
    id: string; device_label: string; device_type: string; browser: string;
    login_at: string; last_activity_at: string; revoked_at: string | null;
    user_name: string; max_devices_per_user: number | null;
  }>(
    `SELECT ds.id, ds.device_label, ds.device_type, ds.browser, ds.login_at, ds.last_activity_at, ds.revoked_at,
            u.full_name AS user_name, p.max_devices_per_user
     FROM device_sessions ds
     JOIN app_users u ON u.id = ds.user_id
     JOIN customer_subscriptions s ON s.company_id = u.company_id
     JOIN subscription_plans p ON p.id = s.plan_id
     WHERE u.company_id = $1
     ORDER BY ds.login_at DESC`,
    [ctx.company.id]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Active Sessions</h1>
        <p className="text-sm text-slate-500">
          Each plan allows {sessions[0]?.max_devices_per_user ?? "a configurable number of"} simultaneously logged-in device(s) per user.
        </p>
      </div>
      <Card>
        <CardHeader title="Device sessions across your team" />
        {sessions.length === 0 ? <EmptyNote>No sessions recorded yet.</EmptyNote> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
              <tr><th className="px-5 py-2">User</th><th className="px-5 py-2">Device</th><th className="px-5 py-2">Logged in</th><th className="px-5 py-2">Status</th><th className="px-5 py-2"></th></tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id} className="border-t border-slate-100">
                  <td className="px-5 py-2.5">{s.user_name}</td>
                  <td className="px-5 py-2.5 text-slate-500">{s.device_label} · {s.browser}</td>
                  <td className="px-5 py-2.5 text-slate-500">{new Date(s.login_at).toLocaleString()}</td>
                  <td className="px-5 py-2.5">
                    {s.revoked_at ? <Badge tone="red">Revoked</Badge> : <Badge tone="green">Active</Badge>}
                  </td>
                  <td className="px-5 py-2.5 text-right">{!s.revoked_at && <RevokeButton id={s.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
