import { redirect } from "next/navigation";
import { requireCompanyContext } from "@/lib/company-session";
import { query } from "@/lib/db";
import { getCompanySubscription, getUserUsage } from "@/lib/subscription-engine";
import { Badge, Card, CardHeader, ProgressBar, EmptyNote } from "@/lib/ui";
import { CreateUserForm } from "./user-form";
import { UserRowActions } from "./row-actions";

export default async function UsersPage() {
  const ctx = await requireCompanyContext();
  if (!ctx) redirect("/login");

  const full = await getCompanySubscription(ctx.company.id);
  const usage = await getUserUsage(ctx.company.id, full!.plan);
  const users = await query<{ id: string; full_name: string; username: string; role: string; status: string; created_at: string }>(
    `SELECT id, full_name, username, role, status, created_at FROM app_users WHERE company_id = $1 ORDER BY created_at`,
    [ctx.company.id]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Users</h1>
        <p className="text-sm text-slate-500">
          {usage.unlimited ? `${usage.used} active users (unlimited on your plan)` : `${usage.used} / ${usage.max} active users used`}
        </p>
        <div className="mt-2 max-w-sm">
          <ProgressBar used={usage.used} max={usage.max} unlimited={usage.unlimited} />
        </div>
      </div>

      <CreateUserForm />

      <Card>
        <CardHeader title="Team" />
        {users.length === 0 ? <EmptyNote>No users yet.</EmptyNote> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-400">
              <tr><th className="px-5 py-2">Name</th><th className="px-5 py-2">Username</th><th className="px-5 py-2">Role</th><th className="px-5 py-2">Status</th><th className="px-5 py-2"></th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="px-5 py-2.5">{u.full_name}</td>
                  <td className="px-5 py-2.5 text-slate-500">{u.username}</td>
                  <td className="px-5 py-2.5 text-slate-500">{u.role}</td>
                  <td className="px-5 py-2.5"><Badge tone={u.status === "ACTIVE" ? "green" : "red"}>{u.status}</Badge></td>
                  <td className="px-5 py-2.5 text-right"><UserRowActions id={u.id} status={u.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
