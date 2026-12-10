import Link from "next/link";
import { Button, Card } from "@/lib/ui";

export default function LandingPage() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <span className="text-lg font-semibold text-slate-900">InvoAccount Cloud</span>
          <nav className="flex items-center gap-3 text-sm">
            <Link href="/login" className="text-slate-600 hover:text-slate-900">Company Login</Link>
            <Link href="/admin/login" className="text-slate-600 hover:text-slate-900">Super Admin</Link>
            <Link href="/register">
              <Button size="sm">Create Free Account</Button>
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto flex max-w-6xl flex-1 flex-col items-center gap-6 px-6 py-20 text-center">
        <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-medium text-indigo-700">
          Phase 1 Prototype — Super Admin &amp; Subscription Platform
        </span>
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Multi-tenant inventory &amp; accounting, with subscriptions built in from day one
        </h1>
        <p className="max-w-xl text-slate-500">
          Self-service registration, Free and Paid plans, configurable usage limits, and
          centralized Super Admin control over every customer, company, brand and shop.
        </p>
        <div className="flex gap-3">
          <Link href="/register"><Button>Create Free Account</Button></Link>
          <Link href="/login"><Button variant="secondary">I already have an account</Button></Link>
        </div>

        <div className="mt-12 grid w-full gap-4 text-left sm:grid-cols-3">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900">Self-service onboarding</h3>
            <p className="mt-1 text-sm text-slate-500">Register, verify your email, and land straight in a Free-plan workspace.</p>
          </Card>
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900">Usage-aware plans</h3>
            <p className="mt-1 text-sm text-slate-500">Bills, users, devices and shops are metered per plan with hard backend limits.</p>
          </Card>
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900">Centralized control</h3>
            <p className="mt-1 text-sm text-slate-500">One Super Admin dashboard for every customer, plan, subscription and audit trail.</p>
          </Card>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-400">
        Prototype build — email delivery, payments and usage limits are simulated for demonstration.
      </footer>
    </main>
  );
}
