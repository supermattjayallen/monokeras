"use client";

import { useActionState, useState } from "react";
import {
  addHours,
  chooseTask,
  clearTimesheet,
  createTask,
  editTask,
  markPaid,
  inviteEmployeeAction,
  setPrice,
  setRate,
  setRoleAction,
  type WorkFormState,
} from "@/app/work/actions";

const initialState: WorkFormState = { error: "" };
const fieldClass =
  "mt-2 w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2 text-base text-ink";

export function CreateTaskForm() {
  const [state, action, pending] = useActionState(createTask, initialState);
  const [billing, setBilling] = useState("fixed");
  const timesheet = billing === "timesheet";

  return (
    <form className="grid gap-5" action={action}>
      <div>
        <label htmlFor="billing" className="text-sm font-medium text-ink">
          Kind
        </label>
        <select
          id="billing"
          name="billing"
          value={billing}
          onChange={(event) => setBilling(event.target.value)}
          className={fieldClass}
        >
          <option value="fixed">Fixed price</option>
          <option value="timesheet">Timesheet</option>
        </select>
      </div>
      <div>
        <label htmlFor="title" className="text-sm font-medium text-ink">
          Title
        </label>
        <input
          id="title"
          name="title"
          type="text"
          required
          maxLength={200}
          autoComplete="off"
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor="details" className="text-sm font-medium text-ink">
          Details
        </label>
        <textarea
          id="details"
          name="details"
          rows={5}
          maxLength={8000}
          className={fieldClass}
        />
      </div>
      {timesheet ? (
        <div>
          <label htmlFor="rate" className="text-sm font-medium text-ink">
            Hourly rate
          </label>
          <input
            id="rate"
            name="rate"
            type="text"
            inputMode="decimal"
            required
            autoComplete="off"
            placeholder="25.00"
            className={fieldClass}
          />
        </div>
      ) : (
        <div>
          <label htmlFor="price" className="text-sm font-medium text-ink">
            Price
          </label>
          <input
            id="price"
            name="price"
            type="text"
            inputMode="decimal"
            required
            autoComplete="off"
            placeholder="150.00"
            className={fieldClass}
          />
        </div>
      )}
      {state.error ? (
        <p role="alert" className="text-sm text-ink">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={pending}>
        {pending ? "Saving…" : "Add task"}
      </button>
    </form>
  );
}

function moneyValue(amount: number | null): string {
  if (amount === null) return "";
  return amount.toFixed(2);
}

export function EditTaskForm({
  taskId,
  title,
  details,
  billing,
  priceAmount,
  rateAmount,
}: {
  taskId: string;
  title: string;
  details: string;
  billing: "fixed" | "timesheet";
  priceAmount: number | null;
  rateAmount: number | null;
}) {
  const [state, action, pending] = useActionState(editTask, initialState);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(billing);

  if (!open) {
    return (
      <button
        type="button"
        className="btn btn-secondary mt-5 min-h-10 px-4 py-2 text-sm"
        onClick={() => setOpen(true)}
      >
        Edit
      </button>
    );
  }

  return (
    <form className="mt-5 grid gap-5" action={action}>
      <input type="hidden" name="taskId" value={taskId} />
      <div>
        <label htmlFor={`edit-title-${taskId}`} className="text-sm font-medium text-ink">
          Title
        </label>
        <input
          id={`edit-title-${taskId}`}
          name="title"
          type="text"
          required
          maxLength={200}
          autoComplete="off"
          defaultValue={title}
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor={`edit-details-${taskId}`} className="text-sm font-medium text-ink">
          Details
        </label>
        <textarea
          id={`edit-details-${taskId}`}
          name="details"
          rows={5}
          maxLength={8000}
          defaultValue={details}
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor={`edit-billing-${taskId}`} className="text-sm font-medium text-ink">
          Kind
        </label>
        <select
          id={`edit-billing-${taskId}`}
          name="billing"
          value={kind}
          onChange={(event) => setKind(event.target.value === "timesheet" ? "timesheet" : "fixed")}
          className={fieldClass}
        >
          <option value="fixed">Fixed price</option>
          <option value="timesheet">Timesheet</option>
        </select>
      </div>
      {kind === "timesheet" ? (
        <div>
          <label htmlFor={`edit-rate-${taskId}`} className="text-sm font-medium text-ink">
            Hourly rate
          </label>
          <input
            id={`edit-rate-${taskId}`}
            name="rate"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="25.00"
            defaultValue={billing === "timesheet" ? moneyValue(rateAmount) : ""}
            className={fieldClass}
          />
        </div>
      ) : (
        <div>
          <label htmlFor={`edit-price-${taskId}`} className="text-sm font-medium text-ink">
            Price
          </label>
          <input
            id={`edit-price-${taskId}`}
            name="price"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="150.00"
            defaultValue={billing === "fixed" ? moneyValue(priceAmount) : ""}
            className={fieldClass}
          />
        </div>
      )}
      {state.error ? (
        <p role="alert" className="text-sm text-ink">
          {state.error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary min-h-10 px-4 py-2 text-sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          className="btn btn-secondary min-h-10 px-4 py-2 text-sm"
          onClick={() => setOpen(false)}
          disabled={pending}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function ClearTimesheetButton({ taskId }: { taskId: string }) {
  const [state, action, pending] = useActionState(clearTimesheet, initialState);

  return (
    <form
      className="mt-4"
      action={action}
      onSubmit={(event) => {
        if (!window.confirm("Clear this timesheet and record that payment was cleared?")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="taskId" value={taskId} />
      {state.error ? (
        <p role="alert" className="mb-3 text-sm text-ink">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-secondary min-h-10 px-4 py-2 text-sm" disabled={pending}>
        {pending ? "Clearing…" : "Clear timesheet"}
      </button>
    </form>
  );
}

export function MarkPaidButton({ taskId }: { taskId: string }) {
  const [state, action, pending] = useActionState(markPaid, initialState);

  return (
    <form
      className="mt-5"
      action={action}
      onSubmit={(event) => {
        if (!window.confirm("Mark this fixed-price task as paid?")) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="taskId" value={taskId} />
      {state.error ? (
        <p role="alert" className="mb-3 text-sm text-ink">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-secondary min-h-10 px-4 py-2 text-sm" disabled={pending}>
        {pending ? "Saving…" : "Mark paid"}
      </button>
    </form>
  );
}

export function AddHoursForm({ taskId }: { taskId: string }) {
  const [state, action, pending] = useActionState(addHours, initialState);
  const fieldId = `hours-${taskId}`;

  return (
    <form className="mt-4 grid gap-3 sm:grid-cols-[12rem_auto] sm:items-end" action={action}>
      <input type="hidden" name="taskId" value={taskId} />
      <div>
        <label htmlFor={fieldId} className="text-sm font-medium text-ink">
          Hours
        </label>
        <input
          id={fieldId}
          name="hours"
          type="text"
          inputMode="decimal"
          required
          autoComplete="off"
          placeholder="1.5"
          className={fieldClass}
        />
      </div>
      <button type="submit" className="btn btn-primary min-h-10 px-4 py-2 text-sm" disabled={pending}>
        {pending ? "Adding…" : "Add hours"}
      </button>
      {state.error ? (
        <p role="alert" className="text-sm text-ink sm:col-span-2">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

export function SetRateForm({ taskId }: { taskId: string }) {
  const [state, action, pending] = useActionState(setRate, initialState);
  const fieldId = `rate-${taskId}`;

  return (
    <form className="mt-4 grid gap-3 sm:grid-cols-[12rem_auto] sm:items-end" action={action}>
      <input type="hidden" name="taskId" value={taskId} />
      <div>
        <label htmlFor={fieldId} className="text-sm font-medium text-ink">
          Hourly rate
        </label>
        <input
          id={fieldId}
          name="rate"
          type="text"
          inputMode="decimal"
          required
          autoComplete="off"
          placeholder="25.00"
          className={fieldClass}
        />
      </div>
      <button type="submit" className="btn btn-secondary min-h-10 px-4 py-2 text-sm" disabled={pending}>
        {pending ? "Saving…" : "Set rate"}
      </button>
      {state.error ? (
        <p role="alert" className="text-sm text-ink sm:col-span-2">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

export function ChooseTaskButton({ taskId }: { taskId: string }) {
  const [state, action, pending] = useActionState(chooseTask, initialState);

  return (
    <form className="mt-5" action={action}>
      <input type="hidden" name="taskId" value={taskId} />
      {state.error ? (
        <p role="alert" className="mb-3 text-sm text-ink">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary min-h-10 px-4 py-2 text-sm" disabled={pending}>
        {pending ? "Choosing…" : "Choose"}
      </button>
    </form>
  );
}

export function SetPriceForm({ taskId }: { taskId: string }) {
  const [state, action, pending] = useActionState(setPrice, initialState);
  const fieldId = `price-${taskId}`;

  return (
    <form className="mt-5 grid gap-3 sm:grid-cols-[12rem_auto] sm:items-end" action={action}>
      <input type="hidden" name="taskId" value={taskId} />
      <div>
        <label htmlFor={fieldId} className="text-sm font-medium text-ink">
          Price
        </label>
        <input
          id={fieldId}
          name="price"
          type="text"
          inputMode="decimal"
          required
          autoComplete="off"
          placeholder="150.00"
          className={fieldClass}
        />
      </div>
      <button type="submit" className="btn btn-secondary min-h-10 px-4 py-2 text-sm" disabled={pending}>
        {pending ? "Saving…" : "Set price"}
      </button>
      {state.error ? (
        <p role="alert" className="text-sm text-ink sm:col-span-2">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteEmployeeAction, initialState);

  return (
    <form className="grid gap-5" action={action}>
      <div>
        <label htmlFor="invite-email" className="text-sm font-medium text-ink">
          Email
        </label>
        <input
          id="invite-email"
          name="email"
          type="email"
          required
          autoComplete="off"
          className={fieldClass}
        />
      </div>
      {state.error ? (
        <p role="alert" className="text-sm text-ink">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={pending}>
        {pending ? "Sending…" : "Send invite"}
      </button>
    </form>
  );
}

export function RoleForm({
  userId,
  email,
  role,
}: {
  userId: string;
  email: string;
  role: "hiring" | "employee" | "both";
}) {
  const [state, action, pending] = useActionState(setRoleAction, initialState);
  const selectId = `role-${userId}`;

  return (
    <form className="flex flex-col gap-3 sm:flex-row sm:items-center" action={action}>
      <input type="hidden" name="userId" value={userId} />
      <label htmlFor={selectId} className="sr-only">
        Role for {email}
      </label>
      <select id={selectId} name="role" defaultValue={role} className={`${fieldClass} mt-0 sm:w-40`}>
        <option value="hiring">Hiring</option>
        <option value="employee">Employee</option>
        <option value="both">Both</option>
      </select>
      <button
        type="submit"
        className="btn btn-secondary min-h-10 px-4 py-2 text-sm"
        disabled={pending}
      >
        {pending ? "Saving…" : "Save role"}
      </button>
      {state.error ? (
        <p role="alert" className="text-sm text-ink">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
