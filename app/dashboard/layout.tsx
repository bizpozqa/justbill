import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCompanyContext } from "@/lib/company-session";
import { logoutCompanyUser } from "@/lib/actions/customer-auth";
import { Button } from "@/lib/ui";

const NAV = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/pos", label: "POS (mock)" },
  { href: "/dashboard/users", label: "Users" },
  { href: "/dashboard/sessions", label: "Sessions" },
  { href: "/dashboard/upgrade", label: "Upgrade Plan" },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCompanyContext();
  if (!ctx) redirect("/login");

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <div>
            <Link href="/" className="text-sm font-semibold text-slate-900">InvoAccount Cloud</Link>
            <p className="text-xs text-slate-400">{ctx.company.company_name}</p>
          </div>
          <nav className="hidden gap-4 text-sm sm:flex">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="text-slate-600 hover:text-indigo-600">
                {item.label}
              </Link>
            ))}
          </nav>
          <form action={logoutCompanyUser}>
            <Button variant="ghost" size="sm" type="submit">Sign out ({ctx.actor.label})</Button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
    </div>
  );
}
