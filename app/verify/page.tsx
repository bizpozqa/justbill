"use client";

import { Suspense, useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { verifyEmail, resendVerification, type FormState } from "@/lib/actions/customer-auth";
import { Button, Card, Input, Label, Alert } from "@/lib/ui";

export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyForm />
    </Suspense>
  );
}

function VerifyForm() {
  const params = useSearchParams();
  const email = params.get("email") ?? "";
  const companyName = params.get("companyName") ?? "";
  const demoOtp = params.get("demoOtp") ?? "";
  const [state, formAction, pending] = useActionState<FormState, FormData>(verifyEmail, undefined);
  const [resendMsg, setResendMsg] = useState<string | null>(null);

  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col justify-center px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-900">Verify your email</h1>
      <p className="mt-1 text-sm text-slate-500">
        We sent a 6-digit code to <span className="font-medium text-slate-700">{email}</span>.
      </p>

      {demoOtp && (
        <Alert tone="info">
          <strong>Simulated email — no real email was sent.</strong> Your prototype verification code is{" "}
          <span className="font-mono text-base">{demoOtp}</span>.
        </Alert>
      )}

      <Card className="mt-4 p-6">
        <form action={formAction} className="space-y-4">
          {state?.error && <Alert tone="danger">{state.error}</Alert>}
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="companyName" value={companyName} />
          <div>
            <Label htmlFor="otp">Verification Code</Label>
            <Input id="otp" name="otp" inputMode="numeric" maxLength={6} required defaultValue={demoOtp} />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Verifying..." : "Verify Email"}
          </Button>
        </form>

        <form
          action={async () => {
            const otp = await resendVerification(email);
            setResendMsg(otp ? `New code sent (simulated): ${otp}` : "Already verified.");
          }}
          className="mt-3"
        >
          <Button type="submit" variant="ghost" size="sm" className="w-full">
            Resend verification code
          </Button>
        </form>
        {resendMsg && <p className="mt-2 text-center text-xs text-emerald-600">{resendMsg}</p>}
      </Card>
    </main>
  );
}
