"use client";

import { useActionState } from "react";
import { setPayCycle, type WorkFormState } from "@/app/work/actions";

const initialState: WorkFormState = { error: "" };

export function CycleForm({ cycle }: { cycle: "monthly" | "semi-monthly" | null }) {
  const [state, action, pending] = useActionState(setPayCycle, initialState);

  return (
    <form className="mt-6 grid gap-4" action={action}>
      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium text-ink">Pay cycle</legend>
        <label className="flex items-start gap-3 text-base leading-7 text-ink">
          <input
            type="radio"
            name="cycle"
            value="monthly"
            defaultChecked={cycle === "monthly"}
            required
            className="mt-1.5"
          />
          <span>Monthly, scheduled on the last day of the month</span>
        </label>
        <label className="flex items-start gap-3 text-base leading-7 text-ink">
          <input
            type="radio"
            name="cycle"
            value="semi-monthly"
            defaultChecked={cycle === "semi-monthly"}
            required
            className="mt-1.5"
          />
          <span>Semi-monthly, scheduled on the 15th and the last day of the month</span>
        </label>
      </fieldset>
      {state.error ? (
        <p role="alert" className="text-sm text-ink">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={pending}>
        {pending ? "Saving…" : "Save cycle"}
      </button>
    </form>
  );
}
