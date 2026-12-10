"use client";

import { useActionState } from "react";
import Link from "next/link";
import { loginCompanyUser, type FormState } from "@/lib/actions/customer-auth";
import { Button, Card, Input, Label, Alert } from "@/lib/ui";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(loginCompanyUser, undefined);

  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col justify-center px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-900">Sign in to your workspace</h1>
      <p className="mt-1 text-sm text-slate-500">For company owners, store admins and group logins.</p>

      <Card className="mt-6 p-6">
        <form action={formAction} className="space-y-4">
          {state?.error && <Alert tone="danger">{state.error}</Alert>}
          <div>
            <Label htmlFor="email">Email or Username</Label>
            <Input id="email" name="email" required />
          </div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" required />
          </div>
          <div>
            <Label htmlFor="deviceLabel">This device&apos;s name (for session tracking)</Label>
            <Input id="deviceLabel" name="deviceLabel" placeholder="e.g. Work Laptop" />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Signing in..." : "Sign In"}
          </Button>
        </form>
      </Card>
      <p className="mt-4 text-center text-sm text-slate-500">
        New here? <Link href="/register" className="text-indigo-600">Create a free account</Link>
      </p>
      <p className="mt-1 text-center text-xs text-slate-400">
        Try a demo login: fatima@brightmart.example / Password@123
      </p>
    </main>
  );
}
