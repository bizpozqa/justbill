"use client";

import { revokeDeviceSession } from "@/lib/actions/company-actions";
import { Button } from "@/lib/ui";

export function RevokeButton({ id }: { id: string }) {
  return <Button size="sm" variant="danger" onClick={() => revokeDeviceSession(id)}>Revoke</Button>;
}
