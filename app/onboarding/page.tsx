"use client";

import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { completeOnboarding, type FormState } from "@/lib/actions/customer-auth";
import { Button, Card, Input, Label, Alert } from "@/lib/ui";

export default function OnboardingPage() {
  return (
    <Suspense>
      <OnboardingForm />
    </Suspense>
  );
}

function OnboardingForm() {
  const params = useSearchParams();
  const companyName = params.get("companyName") ?? "";
  const email = params.get("email") ?? params.get("e") ?? "";
  const [state, formAction, pending] = useActionState<FormState, FormData>(completeOnboarding, undefined);

  return (
    <main className="mx-auto flex max-w-lg flex-1 flex-col justify-center px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-900">Set up your workspace</h1>
      <p className="mt-1 text-sm text-slate-500">
        One more step — tell us about your company, brand and first shop. You&apos;ll start on the Free plan.
      </p>

      <Card className="mt-6 p-6">
        <form action={formAction} className="space-y-4">
          {state?.error && <Alert tone="danger">{state.error}</Alert>}
          <div>
            <Label htmlFor="email">Account email</Label>
            <Input id="email" name="email" type="email" defaultValue={email} required />
          </div>
          <div>
            <Label htmlFor="companyName">Company Information — Company Name</Label>
            <Input id="companyName" name="companyName" defaultValue={companyName} required />
          </div>
          <div>
            <Label htmlFor="brandName">First Brand</Label>
            <Input id="brandName" name="brandName" placeholder={`${companyName} Main Brand`} />
          </div>
          <div>
            <Label htmlFor="shopName">First Shop / Branch</Label>
            <Input id="shopName" name="shopName" placeholder={`${companyName} - Main Branch`} />
          </div>
          <div>
            <Label htmlFor="address">Store Details — Address</Label>
            <Input id="address" name="address" />
          </div>
          <div>
            <Label htmlFor="adminUsername">Initial Administrator Username</Label>
            <Input id="adminUsername" name="adminUsername" placeholder="defaults to your email prefix" />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Setting up..." : "Enter Dashboard"}
          </Button>
        </form>
      </Card>
    </main>
  );
}
