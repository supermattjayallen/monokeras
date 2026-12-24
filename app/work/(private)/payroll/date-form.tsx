"use client";

import { useActionState } from "react";
import { setPaymentDate, type WorkFormState } from "@/app/work/actions";

const initialState: WorkFormState = { error: "" };

export function DateForm({
  paymentKey,
  payDateKey,
  scheduledDateKey,
  scheduledDate,
}: {
  paymentKey: string;
  payDateKey: string;
  scheduledDateKey: string;
  scheduledDate: string;
}) {
  const [state, action, pending] = useActionState(setPaymentDate, initialState);

  return (
    <form className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" action={action}>
      <input type="hidden" name="paymentKey" value={paymentKey} />
      <label className="grid gap-2 text-sm font-medium text-ink">
        Payment date
        <input
          type="date"
          name="payDate"
          defaultValue={payDateKey}
          required
          className="min-h-11 w-full rounded-[var(--radius)] border border-border bg-surface px-3.5 py-2.5 text-base text-ink"
        />
      </label>
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={pending}>
        {pending ? "Saving…" : "Save date"}
      </button>
      {payDateKey !== scheduledDateKey ? (
        <p className="text-sm leading-6 text-muted sm:col-span-2">
          Scheduled for {scheduledDate}. Save the scheduled date to use the cycle again.
        </p>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-sm text-ink sm:col-span-2">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
