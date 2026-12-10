import { PlanForm } from "../plan-form";

export default function NewPlanPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-xl font-semibold text-slate-900">New Subscription Plan</h1>
      <PlanForm />
    </div>
  );
}
