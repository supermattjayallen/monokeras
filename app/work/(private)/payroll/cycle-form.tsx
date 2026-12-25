"use client";

import { useActionState } from "react";
import { removeCycle, type WorkFormState } from "@/app/work/actions";

type CycleItem = {
  id: string;
  kind: "monthly" | "semi-monthly" | "one-time";
  payDate: string;
};

const initialState: WorkFormState = { error: "" };

export function CycleForm({ cycles }: { cycles: CycleItem[] }) {
  return (
    <div className="mt-6 grid gap-6">
      {cycles.length === 0 ? (
        <p className="text-base leading-7 text-muted">No pay cycle yet. Add a detail to set one.</p>
      ) : (
        <ul className="flex list-none flex-col gap-4 p-0">
          {cycles.map((cycle) => (
            <li
              key={cycle.id}
              className="flex flex-col gap-3 border-t border-border pt-4 first:border-t-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-base font-medium text-ink">
                  {cycle.kind === "one-time" ? "One time" : cycle.kind === "monthly" ? "Monthly" : "Semi-monthly"}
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
