"use client";

import { useActionState } from "react";
import { addDetail, type WorkFormState } from "@/app/work/actions";

const initialState: WorkFormState = { error: "" };

export function DetailForm({ payDate }: { payDate: string }) {
  const [state, action, pending] = useActionState(addDetail, initialState);

  return (
    <form className="mt-6 grid gap-4" action={action}>
      <label className="grid gap-2 text-sm font-medium text-ink">
        Purpose
        <input
          type="text"
          name="purpose"
          required
          maxLength={200}
          className="min-h-11 w-full rounded-[var(--radius)] border border-border bg-surface px-3.5 py-2.5 text-base text-ink"
        />
      </label>
      <label className="grid gap-2 text-sm font-medium text-ink">
        Amount
        <input
          type="text"
          name="amount"
          inputMode="decimal"
          required
          className="min-h-11 w-full rounded-[var(--radius)] border border-border bg-surface px-3.5 py-2.5 text-base text-ink"
        />
      </label>
      <label className="grid gap-2 text-sm font-medium text-ink">
        Payment date
        <input
          type="date"
          name="payDate"
          defaultValue={payDate}
          required
          className="min-h-11 w-full rounded-[var(--radius)] border border-border bg-surface px-3.5 py-2.5 text-base text-ink"
        />
      </label>
      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium text-ink">Pay cycle</legend>
        <label className="flex items-start gap-3 text-base leading-7 text-ink">
          <input type="radio" name="cycle" value="one-time" required className="mt-1.5" />
          <span>One time</span>
        </label>
        <label className="flex items-start gap-3 text-base leading-7 text-ink">
          <input type="radio" name="cycle" value="monthly" required className="mt-1.5" />
          <span>Monthly</span>
        </label>
        <label className="flex items-start gap-3 text-base leading-7 text-ink">
          <input type="radio" name="cycle" value="semi-monthly" required className="mt-1.5" />
          <span>Semi-monthly</span>
        </label>
      </fieldset>
      {state.error ? (
        <p role="alert" className="text-sm text-ink">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={pending}>
        {pending ? "Adding…" : "Add detail"}
      </button>
    </form>
  );
}
