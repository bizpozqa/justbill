"use client";

import { useActionState } from "react";
import { loginSuperAdmin, type FormState } from "@/lib/actions/admin-auth";
import { Button, Card, Input, Label, Alert } from "@/lib/ui";

export default function AdminLoginPage() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(loginSuperAdmin, undefined);

  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col justify-center px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-900">SaaS Super Admin</h1>
      <p className="mt-1 text-sm text-slate-500">Centralized platform administration.</p>

      <Card className="mt-6 p-6">
        <form action={formAction} className="space-y-4">
          {state?.error && <Alert tone="danger">{state.error}</Alert>}
          <div>
            <Label htmlFor="username">Username</Label>
            <Input id="username" name="username" defaultValue="admin" required />
          </div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" defaultValue="" required />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Signing in..." : "Sign In"}
          </Button>
        </form>
        <p className="mt-3 text-center text-xs text-slate-400">Demo credentials: admin / Admin@123</p>
      </Card>
    </main>
  );
}
