"use client";

import { useActionState } from "react";
import { addCycle, removeCycle, type WorkFormState } from "@/app/work/actions";
type CycleItem = {
  id: string;
  kind: "monthly" | "semi-monthly";
  payDate: string;
};

const initialState: WorkFormState = { error: "" };

export function CycleForm({ cycles }: { cycles: CycleItem[] }) {
  const [addState, addAction, addPending] = useActionState(addCycle, initialState);

  return (
    <div className="mt-6 grid gap-6">
      {cycles.length === 0 ? (
        <p className="text-base leading-7 text-muted">No pay cycle yet.</p>
      ) : (
        <ul className="flex list-none flex-col gap-4 p-0">
          {cycles.map((cycle) => (
            <li
              key={cycle.id}
              className="flex flex-col gap-3 border-t border-border pt-4 first:border-t-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-base font-medium text-ink">
                  {cycle.kind === "monthly" ? "Monthly" : "Semi-monthly"}
                </p>
                <p className="mt-1 font-mono text-xs uppercase tracking-[0.08em] text-accent">
                  Pay on {cycle.payDate}
                </p>
              </div>
              <RemoveCycleButton cycleId={cycle.id} />
            </li>
          ))}
        </ul>
      )}

      <form className="grid gap-4" action={addAction}>
        <fieldset className="grid gap-3">
          <legend className="text-sm font-medium text-ink">Add a pay cycle</legend>
          <label className="flex items-start gap-3 text-base leading-7 text-ink">
            <input type="radio" name="cycle" value="monthly" required className="mt-1.5" />
            <span>Monthly</span>
          </label>
          <label className="flex items-start gap-3 text-base leading-7 text-ink">
            <input type="radio" name="cycle" value="semi-monthly" required className="mt-1.5" />
            <span>Semi-monthly</span>
          </label>
        </fieldset>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Payment date
          <input
            type="date"
            name="payDate"
            required
            className="min-h-11 w-full rounded-[var(--radius)] border border-border bg-surface px-3.5 py-2.5 text-base text-ink"
          />
        </label>
        {addState.error ? (
          <p role="alert" className="text-sm text-ink">
            {addState.error}
          </p>
        ) : null}
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={addPending}>
          {addPending ? "Adding…" : "Add cycle"}
        </button>
      </form>
    </div>
  );
}

function RemoveCycleButton({ cycleId }: { cycleId: string }) {
  const [state, action, pending] = useActionState(removeCycle, initialState);

  return (
    <form action={action}>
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
