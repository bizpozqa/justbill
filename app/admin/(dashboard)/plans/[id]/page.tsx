import { notFound } from "next/navigation";
import { queryOne } from "@/lib/db";
import type { PlanRow } from "@/lib/subscription-engine";
import { PlanForm } from "../plan-form";

export default async function EditPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const plan = await queryOne<PlanRow>(`SELECT * FROM subscription_plans WHERE id = $1`, [id]);
  if (!plan) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-xl font-semibold text-slate-900">Edit Plan — {plan.plan_name}</h1>
      <PlanForm plan={plan} />
    </div>
  );
}
