"use client";

import { suspendCompanyUser, reactivateCompanyUser } from "@/lib/actions/company-actions";
import { Button } from "@/lib/ui";

export function UserRowActions({ id, status }: { id: string; status: string }) {
  return status === "ACTIVE" ? (
    <Button size="sm" variant="secondary" onClick={() => suspendCompanyUser(id)}>Suspend</Button>
  ) : (
    <Button size="sm" variant="secondary" onClick={() => reactivateCompanyUser(id)}>Reactivate</Button>
  );
}
