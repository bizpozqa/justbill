"use client";

import { suspendCustomer, reactivateCustomer } from "@/lib/actions/admin-actions";
import { Button } from "@/lib/ui";

export function CustomerRowActions({ id, status }: { id: string; status: string }) {
  if (status === "SUSPENDED") {
    return <Button size="sm" variant="secondary" onClick={() => reactivateCustomer(id)}>Reactivate</Button>;
  }
  return (
    <Button
      size="sm" variant="danger"
      onClick={() => {
        const reason = prompt("Reason for suspension?") ?? "Not specified";
        suspendCustomer(id, reason);
      }}
    >
      Suspend
    </Button>
  );
}
