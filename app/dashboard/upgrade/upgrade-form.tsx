"use client";

import { useActionState } from "react";
import { requestUpgrade, type ActionResult } from "@/lib/actions/company-actions";
import { Button, Alert } from "@/lib/ui";

export function UpgradeButton({ planId, label }: { planId: string; label: string }) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(requestUpgrade, undefined);
  return (
    <form action={formAction}>
      <input type="hidden" name="planId" value={planId} />
      <Button type="submit" size="sm" className="w-full" disabled={pending}>
        {pending ? "Switching..." : label}
      </Button>
      {state?.error && <p className="mt-1 text-xs text-rose-600">{state.error}</p>}
      {state?.success && <p className="mt-1 text-xs text-emerald-600">{state.success}</p>}
    </form>
  );
}
