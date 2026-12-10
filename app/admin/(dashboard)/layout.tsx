import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getClockState } from "@/lib/clock";
import { logoutSuperAdmin } from "@/lib/actions/admin-auth";
import { Button } from "@/lib/ui";
import { ClockWidget } from "./clock-widget";

const NAV = [
  { href: "/admin/dashboard", label: "Dashboard" },
  { href: "/admin/plans", label: "Plans" },
  { href: "/admin/customers", label: "Customers & Subscriptions" },
  { href: "/admin/companies", label: "Companies" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
];

export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  const admin = await getSession("super_admin");
  if (!admin) redirect("/admin/login");

  const clock = await getClockState();

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-3">
          <div className="flex items-center gap-6">
            <span className="text-sm font-semibold text-slate-900">InvoAccount Cloud — Super Admin</span>
            <nav className="hidden gap-4 text-sm lg:flex">
              {NAV.map((item) => (
                <Link key={item.href} href={item.href} className="text-slate-600 hover:text-indigo-600">
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <form action={logoutSuperAdmin}>
            <Button variant="ghost" size="sm" type="submit">Sign out ({admin.label})</Button>
          </form>
        </div>
        <div className="mx-auto max-w-7xl px-6 pb-3">
          <ClockWidget now={clock.now.toString()} isSimulated={clock.isSimulated} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">{children}</main>
    </div>
  );
}
