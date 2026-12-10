"use client";

import { useActionState } from "react";
import { createCompanyUser, type ActionResult } from "@/lib/actions/company-actions";
import { Button, Card, CardHeader, Input, Label, Select, Alert } from "@/lib/ui";

export function CreateUserForm() {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(createCompanyUser, undefined);

  return (
    <Card>
      <CardHeader title="Add Team Member" subtitle="Blocked automatically once your plan's user limit is reached" />
      <form action={formAction} className="space-y-4 px-5 py-4">
        {state?.error && <Alert tone="danger">{state.error}</Alert>}
        {state?.success && <Alert tone="success">{state.success}</Alert>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="fullName">Full Name</Label>
            <Input id="fullName" name="fullName" required />
          </div>
          <div>
            <Label htmlFor="username">Username</Label>
            <Input id="username" name="username" required />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="email">Email (optional)</Label>
            <Input id="email" name="email" type="email" />
          </div>
          <div>
            <Label htmlFor="role">Role</Label>
            <Select id="role" name="role" defaultValue="EMPLOYEE">
              <option value="STORE_ADMIN">Store Administrator</option>
              <option value="EMPLOYEE">Employee</option>
              <option value="GROUP_LOGIN">Group Login</option>
            </Select>
          </div>
        </div>
        <Button type="submit" disabled={pending}>{pending ? "Adding..." : "Add User"}</Button>
      </form>
    </Card>
  );
}
