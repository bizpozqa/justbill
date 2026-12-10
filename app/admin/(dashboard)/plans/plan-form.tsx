"use client";

import { useActionState, useState } from "react";
import { savePlan, type ActionResult } from "@/lib/actions/admin-actions";
import { Button, Card, Input, Label, Select, Alert } from "@/lib/ui";
import type { PlanRow } from "@/lib/subscription-engine";

function LimitField({ name, label, defaultValue }: { name: string; label: string; defaultValue: number | null }) {
  const [unlimited, setUnlimited] = useState(defaultValue === null);
  return (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={name} name={name} type="number" min="0" disabled={unlimited}
          defaultValue={defaultValue ?? ""} className={unlimited ? "opacity-40" : ""}
        />
        <label className="flex items-center gap-1 whitespace-nowrap text-xs text-slate-500">
          <input
            type="checkbox" name={`${name}_unlimited`} checked={unlimited}
            onChange={(e) => setUnlimited(e.target.checked)}
          />
          Unlimited
        </label>
      </div>
    </div>
  );
}

export function PlanForm({ plan }: { plan?: PlanRow }) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(savePlan, undefined);

  return (
    <Card className="p-6">
      <form action={formAction} className="space-y-5">
        {state?.error && <Alert tone="danger">{state.error}</Alert>}
        <input type="hidden" name="id" defaultValue={plan?.id ?? ""} />

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="planName">Plan Name</Label>
            <Input id="planName" name="planName" defaultValue={plan?.plan_name} required />
          </div>
          <div>
            <Label htmlFor="planCode">Plan Code</Label>
            <Input id="planCode" name="planCode" defaultValue={plan?.plan_code} required disabled={!!plan} />
          </div>
        </div>

        <div>
          <Label htmlFor="planDescription">Plan Description</Label>
          <Input id="planDescription" name="planDescription" defaultValue={plan?.plan_description ?? ""} />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="planCategory">Plan Category</Label>
            <Select id="planCategory" name="planCategory" defaultValue={plan?.plan_category ?? "PAID"}>
              <option value="FREE">Free</option>
              <option value="PAID">Paid</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="monthlyPrice">Monthly Price</Label>
            <Input id="monthlyPrice" name="monthlyPrice" type="number" step="0.01" defaultValue={plan?.monthly_price ?? "0"} />
          </div>
          <div>
            <Label htmlFor="yearlyPrice">Yearly Price</Label>
            <Input id="yearlyPrice" name="yearlyPrice" type="number" step="0.01" defaultValue={plan?.yearly_price ?? "0"} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <LimitField name="maxShops" label="Maximum Shops" defaultValue={plan?.max_shops ?? 1} />
          <LimitField name="maxBrands" label="Maximum Brands" defaultValue={plan?.max_brands ?? 1} />
          <LimitField name="maxBills" label="Maximum Monthly Bills" defaultValue={plan?.max_monthly_bills ?? 100} />
          <LimitField name="maxUsers" label="Maximum Users" defaultValue={plan?.max_users ?? 2} />
          <LimitField name="maxDevices" label="Max Devices / User" defaultValue={plan?.max_devices_per_user ?? 1} />
          <div>
            <Label htmlFor="trialPeriodDays">Trial Period (days, optional)</Label>
            <Input id="trialPeriodDays" name="trialPeriodDays" type="number" min="0" defaultValue={plan?.trial_period_days ?? ""} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="limitBehavior">When a limit is reached</Label>
            <Select id="limitBehavior" name="limitBehavior" defaultValue={plan?.limit_behavior ?? "BLOCK"}>
              <option value="BLOCK">Block additional usage</option>
              <option value="ALLOW_WITH_APPROVAL">Allow with admin-approved exception</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="status">Plan Status</Label>
            <Select id="status" name="status" defaultValue={plan?.status ?? "ACTIVE"}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="displayOrder">Display Order</Label>
            <Input id="displayOrder" name="displayOrder" type="number" defaultValue={plan?.display_order ?? 0} />
          </div>
        </div>

        <Button type="submit" disabled={pending}>{pending ? "Saving..." : plan ? "Save Changes" : "Create Plan"}</Button>
      </form>
    </Card>
  );
}
