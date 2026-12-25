"use client";

import { useActionState } from "react";
import { editCycle, removeCycle, type WorkFormState } from "@/app/work/actions";

type CycleItem = {
  id: string;
  kind: "monthly" | "semi-monthly" | "one-time";
  payDate: string;
  payDateKey: string;
};

const initialState: WorkFormState = { error: "" };

export function CycleForm({ cycles }: { cycles: CycleItem[] }) {
  return (
    <div className="mt-6 grid gap-6">
      {cycles.length === 0 ? (
        <p className="text-base leading-7 text-muted">No pay cycle yet. Add a detail to set one.</p>
      ) : (
        <ul className="flex list-none flex-col gap-6 p-0">
          {cycles.map((cycle) => (
            <li key={cycle.id} className="border-t border-border pt-4 first:border-t-0 first:pt-0">
              <div>
                <p className="text-base font-medium text-ink">
                  {cycle.kind === "one-time" ? "One time" : cycle.kind === "monthly" ? "Monthly" : "Semi-monthly"}
                </p>
                <p className="mt-1 font-mono text-xs uppercase tracking-[0.08em] text-accent">
                  Pay on {cycle.payDate}
                </p>
              </div>
              <EditCycleForm cycle={cycle} />
              <RemoveCycleButton cycleId={cycle.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EditCycleForm({ cycle }: { cycle: CycleItem }) {
  const [state, action, pending] = useActionState(editCycle, initialState);
  const kindName = `cycle-${cycle.id}`;

  return (
    <form className="mt-4 grid gap-4" action={action}>
      <input type="hidden" name="cycleId" value={cycle.id} />
      <label className="grid gap-2 text-sm font-medium text-ink">
        Payment date
        <input
          type="date"
          name="payDate"
          defaultValue={cycle.payDateKey}
          required
          className="min-h-11 w-full rounded-[var(--radius)] border border-border bg-surface px-3.5 py-2.5 text-base text-ink"
        />
      </label>
      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium text-ink">Pay cycle</legend>
        <label className="flex items-start gap-3 text-base leading-7 text-ink">
          <input
            type="radio"
            name={kindName}
            value="one-time"
            defaultChecked={cycle.kind === "one-time"}
            required
            className="mt-1.5"
          />
          <span>One time</span>
        </label>
        <label className="flex items-start gap-3 text-base leading-7 text-ink">
          <input
            type="radio"
            name={kindName}
            value="monthly"
            defaultChecked={cycle.kind === "monthly"}
            required
            className="mt-1.5"
          />
          <span>Monthly</span>
        </label>
        <label className="flex items-start gap-3 text-base leading-7 text-ink">
          <input
            type="radio"
            name={kindName}
            value="semi-monthly"
            defaultChecked={cycle.kind === "semi-monthly"}
            required
            className="mt-1.5"
          />
          <span>Semi-monthly</span>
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

function RemoveCycleButton({ cycleId }: { cycleId: string }) {
  const [state, action, pending] = useActionState(removeCycle, initialState);

  return (
    <form className="mt-3" action={action}>
      <input type="hidden" name="cycleId" value={cycleId} />
      <button type="submit" className="btn btn-secondary w-full sm:w-auto" disabled={pending}>
        {pending ? "Removing…" : "Remove"}
      </button>
      {state.error ? (
        <p role="alert" className="mt-2 text-sm text-ink">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
