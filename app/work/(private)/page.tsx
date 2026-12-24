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
import { detailParts } from "@/lib/work/details";
import { requireWorkSession } from "@/lib/work/guard";
import { readWorkRealtimeAuth } from "@/lib/work/realtime";
import { loadWorkspace, type TaskItem } from "@/lib/work/tasks";
import { TaskRefresh } from "@/app/work/(private)/task-refresh";

export default async function WorkPage() {
  const user = await requireWorkSession();
  const workspace = await loadWorkspace(user.id);
  const realtime = workspace.kind === "ready" ? await readWorkRealtimeAuth() : null;

  const count = workspace.kind === "ready" ? workspace.tasks.length : null;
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
              <p className="mt-4 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
                {intro}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {workspace.kind === "ready" && workspace.isAdmin ? (
              <Link href="/work/payroll" className="btn btn-secondary">
                Payroll
              </Link>
            ) : null}
            {count !== null ? (
              <p className="font-mono text-sm uppercase tracking-[0.08em] text-accent">
                {count} {count === 1 ? "task" : "tasks"}
              </p>
            ) : null}
          </div>
        </div>

        {workspace.kind === "unavailable" ? (
          <div className="surface-card mt-12 p-6 sm:p-8" role="alert">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
              Tasks are unavailable right now
            </h2>
            <p className="mt-3 text-base leading-7 text-muted">Try again in a moment.</p>
          </div>
        ) : null}

        {workspace.kind === "denied" ? (
          <div className="surface-card mt-12 p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
              This workspace is for employees
            </h2>
            <p className="mt-3 text-base leading-7 text-muted">
              Your account does not include employee tasks.
            </p>
            <p className="mt-6">
              <Link href="/hiring" className="btn btn-secondary">
                Open the hiring workspace
              </Link>
            </p>
          </div>
        ) : null}

        {workspace.kind === "ready" && workspace.unpaid ? (
          <div className="surface-card mt-12 overflow-hidden">
            <div className="grid gap-6 bg-accent-soft/70 p-6 sm:p-8 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end lg:gap-12">
              <div>
                <p className="eyebrow mb-4">Unpaid</p>
                <p className="text-4xl font-semibold tracking-[-0.04em] text-ink sm:text-5xl">
                  {workspace.unpaid.money}
                </p>
              </div>
              <p className="max-w-xl text-base leading-7 text-ink-soft">
                Fixed prices not yet paid, plus uncleared hours multiplied by each timesheet’s
                hourly rate. Hours on a timesheet with no rate are not included.
              </p>
            </div>
          </div>
        ) : null}

        {realtime ? <TaskRefresh {...realtime} /> : null}

        {workspace.kind === "ready" ? (
          <div
            className={`mt-12 grid items-start gap-4 ${
              workspace.isAdmin
                ? "lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.7fr)]"
                : ""
            }`}
          >
            <div className={workspace.isAdmin ? "order-2 lg:order-1" : undefined}>
              {workspace.tasks.length === 0 ? (
                <div className="surface-card p-6 sm:p-8">
                  <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
                    No tasks yet
                  </h2>
                  <p className="mt-3 text-base leading-7 text-muted">
                    {workspace.isAdmin
                      ? "When you add a task, it will show up here as a fixed price or a timesheet."
                      : "When a task is open, a fixed price shows what it pays. A timesheet shows its hourly rate, and you add hours."}
                  </p>
                </div>
              ) : (
                <ul className="flex list-none flex-col gap-4 p-0">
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
              )}
            </div>

            {workspace.isAdmin ? (
              <div className="surface-card order-1 p-6 sm:p-8 lg:order-2">
                <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">Add a task</h2>
                <div className="mt-6">
                  <CreateTaskForm />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {workspace.kind === "ready" && workspace.isAdmin ? (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="surface-card p-6 sm:p-8">
              <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
                Invite an employee
              </h2>
              <p className="mt-3 text-base leading-7 text-muted">
                They get an email link and choose a password. A new invite is an employee.
              </p>
              <div className="mt-6">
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
                <ul className="mt-2 flex list-none flex-col p-0">
                  {workspace.people.map((person) => (
                    <li key={person.id} className="border-t border-border py-5 first:border-t-0">
                      <div className="flex flex-col gap-4">
                        <div className="min-w-0">
                          <p className="break-all text-base font-medium text-ink">
                            {person.email}
                            {person.id === user.id ? " (you)" : ""}
                          </p>
                          {person.isAdmin ? (
                            <p className="mt-2 font-mono text-xs uppercase tracking-[0.08em] text-accent">
                              Admin
                            </p>
                          ) : null}
                        </div>
                        <RoleForm userId={person.id} email={person.email} role={person.role} />
                      </div>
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
  const showTimesheet = task.billing === "timesheet" && (task.mine || showAssignee);
  const showChoose =
    canChoose && !task.mine && (task.billing === "timesheet" || task.priceLabel);
  const showSetPrice = canSetPrice && task.billing === "fixed" && !task.priceLabel;
  const showMarkPaid =
    canMarkPaid && task.billing === "fixed" && task.assigned && Boolean(task.priceLabel) && !task.paid;
  const showDone = task.mine && task.status === "open";

  return (
    <li>
      <article className="surface-card p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p
            className={`font-mono text-xs uppercase tracking-[0.08em] ${
              task.status === "open" ? "text-accent" : "text-muted"
            }`}
          >
            {task.available ? "Open" : task.status === "open" ? "Chosen" : "Done"}
            <span aria-hidden="true"> · </span>
            {task.billing === "timesheet" ? "Timesheet" : "Fixed price"}
          </p>
          <p className="text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
            {task.billing === "timesheet"
              ? (task.rateLabel ?? "Rate not set")
              : (task.priceLabel ?? "Price not set")}
          </p>
        </div>
        <h2 className="mt-4 break-words text-2xl font-semibold tracking-[-0.03em] text-ink">
          {task.title}
        </h2>
        {task.details ? (
          <p className="mt-3 max-w-2xl whitespace-pre-wrap text-base leading-7 text-muted">
            {detailParts(task.details).map((part, index) =>
              part.type === "link" ? (
                <a
                  key={index}
                  href={part.text}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all text-accent underline decoration-accent/40 underline-offset-4"
                >
                  {part.text}
                </a>
              ) : (
                <span key={index}>{part.text}</span>
              ),
            )}
          </p>
        ) : null}
        {showAssignee ? (
          <p className="mt-4 break-all text-base leading-7 text-muted">
            {task.available ? "Not chosen yet" : (task.assigneeEmail ?? "Employee")}
            {task.mine ? " · You" : ""}
          </p>
        ) : null}

        {showTimesheet ? (
          <div className="mt-6 rounded-[var(--radius)] border border-border bg-surface-muted/70 p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h3 className="font-mono text-xs uppercase tracking-[0.08em] text-accent">
                Timesheet
              </h3>
              {task.hoursTotalLabel ? (
                <p className="text-base font-medium text-ink">{task.hoursTotalLabel}</p>
              ) : null}
            </div>
            {canSetPrice && !task.rateLabel ? <SetRateForm taskId={task.id} /> : null}
            {task.hourEntries.length === 0 ? (
              <p className="mt-3 text-base leading-7 text-muted">No hours yet.</p>
            ) : (
              <ul className="mt-4 flex list-none flex-col divide-y divide-border p-0">
                {task.hourEntries.map((entry) => (
                  <li key={entry.id} className="py-3 text-sm leading-6 text-ink-soft first:pt-0">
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

        {showSetPrice ? <SetPriceForm taskId={task.id} /> : null}

        {showChoose || showMarkPaid || showDone ? (
          <div className="mt-6 flex flex-wrap gap-3">
            {showChoose ? <ChooseTaskButton taskId={task.id} /> : null}
            {showDone ? (
              <form action={completeTask}>
                <input type="hidden" name="taskId" value={task.id} />
                <button type="submit" className="btn btn-secondary">
                  Mark done
                </button>
              </form>
            ) : null}
            {showMarkPaid ? <MarkPaidButton taskId={task.id} /> : null}
          </div>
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
