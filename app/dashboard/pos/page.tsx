import { redirect } from "next/navigation";
import { requireCompanyContext } from "@/lib/company-session";
import { SubscriptionWidget } from "@/lib/subscription-widget";
import { PosForm } from "./pos-form";

export default async function PosPage() {
  const ctx = await requireCompanyContext();
  if (!ctx) redirect("/login");

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">POS (mock)</h1>
        <p className="text-sm text-slate-500">
          Every posted bill checks subscription validity and the monthly bill allowance before it goes through.
        </p>
      </div>
      <SubscriptionWidget companyId={ctx.company.id} compact />
      <PosForm />
    </div>
  );
}
