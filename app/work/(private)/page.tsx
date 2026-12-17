import Link from "next/link";
import { completeTask } from "@/app/work/actions";
import {
  AddHoursForm,
  ChooseTaskButton,
  ClearTimesheetButton,
  CreateTaskForm,
  EditTaskForm,
  MarkPaidButton,
  InviteForm,
  RoleForm,
  SetPriceForm,
  SetRateForm,
} from "@/app/work/(private)/work-forms";
import { requireWorkSession } from "@/lib/work/guard";
import { loadWorkspace, type TaskItem } from "@/lib/work/tasks";

export default async function WorkPage() {
  const user = await requireWorkSession();
  const workspace = await loadWorkspace(user.id);

  const count =
    workspace.kind === "ready" ? workspace.tasks.length : null;
  const intro =
    workspace.kind === "ready" && workspace.isAdmin
      ? "Set a fixed price or an hourly rate when you add a task."
      : "A fixed price shows what the task pays. A timesheet pays an hourly rate, and you add hours.";

  return (
    <section className="section-pad" aria-labelledby="tasks-heading">
      <div className="site-shell">
        <p className="eyebrow mb-4">Work</p>
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <h1
              id="tasks-heading"
              className="text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl"
            >
              Tasks
            </h1>
            {workspace.kind === "ready" ? (
              <p className="mt-4 text-base leading-7 text-muted sm:text-lg">{intro}</p>
            ) : null}
          </div>
          {count !== null ? (
            <p className="font-mono text-sm uppercase tracking-[0.08em] text-accent">
              {count} {count === 1 ? "task" : "tasks"}
            </p>
          ) : null}
        </div>

        {workspace.kind === "unavailable" ? (
          <div className="surface-card mt-10 p-6 sm:p-8" role="alert">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
              Tasks are unavailable right now
            </h2>
            <p className="mt-3 text-base leading-7 text-muted">Try again in a moment.</p>
          </div>
        ) : null}

        {workspace.kind === "denied" ? (
          <div className="surface-card mt-10 p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
              This workspace is for employees
            </h2>
            <p className="mt-3 text-base leading-7 text-muted">
              Your account does not include employee tasks.
            </p>
            <p className="mt-5">
              <Link
                href="/hiring"
                className="text-sm font-medium text-ink-soft no-underline hover:text-ink"
              >
                Open the hiring workspace
              </Link>
            </p>
          </div>
        ) : null}

        {workspace.kind === "ready" && workspace.unpaid ? (
          <div className="surface-card mt-10 p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
              Your unpaid total
            </h2>
            <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink">
              {workspace.unpaid.money}
            </p>
            <p className="mt-3 text-base leading-7 text-muted">
              Fixed prices not yet paid, plus uncleared hours multiplied by each timesheet’s
              hourly rate. Hours on a timesheet with no rate are not included.
            </p>
          </div>
        ) : null}

        {workspace.kind === "ready" && workspace.isAdmin ? (
          <div className="surface-card mt-10 p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
              Add a task
            </h2>
            <div className="mt-6">
              <CreateTaskForm />
            </div>
          </div>
        ) : null}

        {workspace.kind === "ready" && workspace.tasks.length === 0 ? (
          <div className="surface-card mt-10 p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">No tasks yet</h2>
            <p className="mt-3 text-base leading-7 text-muted">
              {workspace.isAdmin
                ? "When you add a task, it will show up here as a fixed price or a timesheet."
                : "When a task is open, a fixed price shows what it pays. A timesheet shows its hourly rate, and you add hours."}
            </p>
          </div>
        ) : null}

        {workspace.kind === "ready" && workspace.tasks.length > 0 ? (
          <ul className="mt-10 flex list-none flex-col gap-4 p-0">
            {workspace.tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                showAssignee={workspace.isAdmin}
                canChoose={workspace.canChoose}
                canSetPrice={workspace.isAdmin}
                canClear={workspace.isAdmin}
                canMarkPaid={workspace.isAdmin}
                canEdit={workspace.isAdmin}
              />
            ))}
          </ul>
        ) : null}

        {workspace.kind === "ready" && workspace.isAdmin ? (
          <div className="mt-10 grid gap-4">
            <div className="surface-card p-6 sm:p-8">
              <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
                Invite an employee
              </h2>
              <p className="mt-3 text-base leading-7 text-muted">
                They get an email link and choose a password. A new invite is an employee.
              </p>
              <div className="mt-6 max-w-md">
                <InviteForm />
              </div>
            </div>

            <div className="surface-card p-6 sm:p-8">
              <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">People</h2>
              {workspace.directoryError ? (
                <p className="mt-3 text-base leading-7 text-muted" role="alert">
                  People could not be loaded.
                </p>
              ) : workspace.people.length === 0 ? (
                <p className="mt-3 text-base leading-7 text-muted">No accounts yet.</p>
              ) : (
                <ul className="mt-4 flex list-none flex-col gap-0 divide-y divide-border p-0">
                  {workspace.people.map((person) => (
                    <li
                      key={person.id}
                      className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="break-all text-base text-ink">
                          {person.email}
                          {person.id === user.id ? " (you)" : ""}
                        </p>
                        {person.isAdmin ? (
                          <p className="mt-1 font-mono text-xs uppercase tracking-[0.08em] text-accent">
                            Admin
                          </p>
                        ) : null}
                      </div>
                      <RoleForm userId={person.id} email={person.email} role={person.role} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function TaskCard({
  task,
  showAssignee,
  canChoose,
  canSetPrice,
  canClear,
  canMarkPaid,
  canEdit,
}: {
  task: TaskItem;
  showAssignee: boolean;
  canChoose: boolean;
  canSetPrice: boolean;
  canClear: boolean;
  canMarkPaid: boolean;
  canEdit: boolean;
}) {
  return (
    <li>
      <article className="surface-card p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p
            className={`font-mono text-xs uppercase tracking-[0.08em] ${
              task.status === "open" ? "text-accent" : "text-muted"
            }`}
          >
            {task.available ? "Open" : task.status === "open" ? "Chosen" : "Done"}
            {" · "}
            {task.billing === "timesheet" ? "Timesheet" : "Fixed price"}
          </p>
          <p className="text-2xl font-semibold tracking-[-0.03em] text-ink">
            {task.billing === "timesheet"
              ? (task.rateLabel ?? "Rate not set")
              : (task.priceLabel ?? "Price not set")}
          </p>
        </div>
        <h2 className="mt-3 break-words text-2xl font-semibold tracking-[-0.03em] text-ink">
          {task.title}
        </h2>
        {task.details ? (
          <p className="mt-3 whitespace-pre-wrap text-base leading-7 text-muted">{task.details}</p>
        ) : null}
        {showAssignee ? (
          <p className="mt-3 break-all text-base leading-7 text-muted">
            {task.available ? "Not chosen yet" : (task.assigneeEmail ?? "Employee")}
            {task.mine ? " · You" : ""}
          </p>
        ) : null}
        <p className="mt-5 text-sm text-ink">{task.createdLabel}</p>
        {task.billing === "timesheet" && (task.mine || showAssignee) ? (
          <div className="mt-5">
            <h3 className="text-sm font-medium text-ink">Timesheet</h3>
            {task.hoursTotalLabel ? (
              <p className="mt-2 text-base text-ink">{task.hoursTotalLabel}</p>
            ) : null}
            {canSetPrice && !task.rateLabel ? <SetRateForm taskId={task.id} /> : null}
            {task.hourEntries.length === 0 ? (
              <p className="mt-2 text-base leading-7 text-muted">No hours yet.</p>
            ) : (
              <ul className="mt-2 flex list-none flex-col gap-1 p-0">
                {task.hourEntries.map((entry) => (
                  <li key={entry.id} className="text-sm text-muted">
                    {entry.label}
                  </li>
                ))}
              </ul>
            )}
            {task.mine ? <AddHoursForm taskId={task.id} /> : null}
            {canClear && task.hourEntries.length > 0 ? (
              <ClearTimesheetButton taskId={task.id} />
            ) : null}
          </div>
        ) : null}
        {canChoose && task.available && (task.billing === "timesheet" || task.priceLabel) ? (
          <ChooseTaskButton taskId={task.id} />
        ) : null}
        {canSetPrice && task.billing === "fixed" && !task.priceLabel ? (
          <SetPriceForm taskId={task.id} />
        ) : null}
        {canMarkPaid &&
        task.billing === "fixed" &&
        task.assigned &&
        task.priceLabel &&
        !task.paid ? (
          <MarkPaidButton taskId={task.id} />
        ) : null}
        {task.mine && task.status === "open" ? (
          <form className="mt-5" action={completeTask}>
            <input type="hidden" name="taskId" value={task.id} />
            <button type="submit" className="btn btn-secondary min-h-10 px-4 py-2 text-sm">
              Mark done
            </button>
          </form>
        ) : null}
        {canEdit ? (
          <EditTaskForm
            taskId={task.id}
            title={task.title}
            details={task.details}
            billing={task.billing}
            priceAmount={task.priceAmount}
            rateAmount={task.rateAmount}
          />
        ) : null}
      </article>
    </li>
  );
}
