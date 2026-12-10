import { query } from "@/lib/db";
import { Badge, Card, EmptyNote } from "@/lib/ui";

export default async function AuditLogsPage() {
  const logs = await query<{
    action: string; actor_label: string; company_name: string | null; target_type: string | null;
    target_id: string | null; reason: string | null; created_at: string;
  }>(
    `SELECT a.action, a.actor_label, c.company_name, a.target_type, a.target_id, a.reason, a.created_at
     FROM audit_logs a LEFT JOIN companies c ON c.id = a.company_id
     ORDER BY a.created_at DESC LIMIT 200`
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Audit Logs</h1>
        <p className="text-sm text-slate-500">Every sensitive action across the platform — registrations, overrides, suspensions, sessions.</p>
      </div>
      <Card>
        {logs.length === 0 ? <EmptyNote>No audit entries yet.</EmptyNote> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
              <tr><th className="px-5 py-2">Action</th><th className="px-5 py-2">Actor</th><th className="px-5 py-2">Company</th><th className="px-5 py-2">Reason</th><th className="px-5 py-2">When</th></tr>
            </thead>
            <tbody>
              {logs.map((l, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="px-5 py-2.5"><Badge tone="indigo">{l.action}</Badge></td>
                  <td className="px-5 py-2.5 text-slate-600">{l.actor_label}</td>
                  <td className="px-5 py-2.5 text-slate-500">{l.company_name ?? "—"}</td>
                  <td className="px-5 py-2.5 text-slate-500">{l.reason ?? "—"}</td>
                  <td className="px-5 py-2.5 text-xs text-slate-400">{new Date(l.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
