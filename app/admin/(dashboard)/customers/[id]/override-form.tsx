"use client";

import { useActionState } from "react";
import { adminChangeSubscription, type ActionResult } from "@/lib/actions/admin-actions";
import { Button, Input, Label, Select, Alert } from "@/lib/ui";
import type { PlanRow } from "@/lib/subscription-engine";

export function OverrideForm({
  subscriptionId, companyId, currentPlanId, currentStatus, currentEndDate, plans,
}: {
  subscriptionId: string; companyId: string; currentPlanId: string; currentStatus: string;
  currentEndDate: string | null; plans: PlanRow[];
}) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(adminChangeSubscription, undefined);

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && <Alert tone="danger">{state.error}</Alert>}
      {state?.success && <Alert tone="success">{state.success}</Alert>}
      <input type="hidden" name="subscriptionId" value={subscriptionId} />
      <input type="hidden" name="companyId" value={companyId} />

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="planId">Plan</Label>
          <Select id="planId" name="planId" defaultValue={currentPlanId}>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.plan_name}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="status">Status</Label>
          <Select id="status" name="status" defaultValue={currentStatus}>
            <option value="ACTIVE">Active</option>
            <option value="TRIALING">Trialing</option>
            <option value="GRACE">Grace</option>
            <option value="EXPIRED">Expired</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="endDate">Expiry Date</Label>
          <Input id="endDate" name="endDate" type="date" defaultValue={currentEndDate ? currentEndDate.slice(0, 10) : ""} />
        </div>
      </div>
      <div>
        <Label htmlFor="reason">Reason (required for audit log)</Label>
        <Input id="reason" name="reason" placeholder="e.g. Manual override: customer requested plan correction" required />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Apply Override"}</Button>
    </form>
  );
}
