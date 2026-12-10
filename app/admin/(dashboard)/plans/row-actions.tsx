"use client";

import { togglePlanStatus, deletePlan } from "@/lib/actions/admin-actions";
import { Button } from "@/lib/ui";

export function PlanRowActions({ id, status }: { id: string; status: string }) {
  return (
    <div className="flex justify-end gap-2">
      <Button size="sm" variant="secondary" onClick={() => togglePlanStatus(id)}>
        {status === "ACTIVE" ? "Deactivate" : "Activate"}
      </Button>
      <Button
        size="sm" variant="danger"
        onClick={async () => {
          const res = await deletePlan(id);
          if (res?.error) alert(res.error);
        }}
      >
        Delete
      </Button>
    </div>
  );
}
