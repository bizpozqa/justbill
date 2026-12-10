"use client";

import { useActionState } from "react";
import { postBill, type ActionResult } from "@/lib/actions/company-actions";
import { Button, Card, CardHeader, Input, Label, Select, Alert } from "@/lib/ui";

export function PosForm() {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(postBill, undefined);

  return (
    <Card>
      <CardHeader title="New Sale" subtitle="Simulated point-of-sale transaction" />
      <form action={formAction} className="space-y-4 px-5 py-4">
        {state?.error && <Alert tone="danger">{state.error}</Alert>}
        {state?.success && <Alert tone="success">{state.success}</Alert>}
        <div>
          <Label htmlFor="docType">Document Type</Label>
          <Select id="docType" name="docType" defaultValue="SALES_INVOICE">
            <option value="SALES_INVOICE">Sales Invoice</option>
            <option value="POS_RECEIPT">POS Receipt</option>
            <option value="SALES_RETURN">Sales Return (not counted against limit)</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="amount">Amount</Label>
          <Input id="amount" name="amount" type="number" step="0.01" min="0" defaultValue="25.00" required />
        </div>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Posting..." : "Post Bill"}
        </Button>
      </form>
    </Card>
  );
}
