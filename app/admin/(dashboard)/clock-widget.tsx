"use client";

import { useActionState } from "react";
import { setClock, advanceClock, resetClock, type ActionResult } from "@/lib/actions/admin-actions";
import { Button, Input } from "@/lib/ui";

export function ClockWidget({ now, isSimulated }: { now: string; isSimulated: boolean }) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(setClock, undefined);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
      <span className={isSimulated ? "font-medium text-amber-700" : "text-slate-500"}>
        Platform clock: <strong>{now}</strong> {isSimulated && "(simulated)"}
      </span>
      <form action={formAction} className="flex items-center gap-1">
        <Input type="date" name="date" className="h-7 w-36 py-1 text-xs" />
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>Set</Button>
      </form>
      <Button size="sm" variant="secondary" onClick={() => advanceClock(1)}>+1 day</Button>
      <Button size="sm" variant="secondary" onClick={() => advanceClock(7)}>+7 days</Button>
      <Button size="sm" variant="secondary" onClick={() => advanceClock(30)}>+30 days</Button>
      <Button size="sm" variant="ghost" onClick={() => resetClock()}>Reset to real time</Button>
      {state?.success && <span className="text-emerald-600">{state.success}</span>}
      {state?.error && <span className="text-rose-600">{state.error}</span>}
    </div>
  );
}
