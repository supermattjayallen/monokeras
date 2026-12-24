import Link from "next/link";
import { CycleForm } from "@/app/work/(private)/payroll/cycle-form";
import { requireWorkSession } from "@/lib/work/guard";
import { loadPayroll } from "@/lib/work/payroll";

export default async function PayrollPage() {
  const user = await requireWorkSession();
  const payroll = await loadPayroll(user.id);

  return (
    <section className="section-pad" aria-labelledby="payroll-heading">
      <div className="site-shell">
        <p className="eyebrow mb-4">Work</p>
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <h1
              id="payroll-heading"
              className="text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl"
            >
              Payroll
            </h1>
            {payroll.kind === "ready" ? (
              <p className="mt-4 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
                Unpaid fixed prices and uncleared timesheet hours, grouped by employee and the date
                payment should be made.
              </p>
            ) : null}
          </div>
          <p>
            <Link href="/work" className="btn btn-secondary">
              Back to tasks
            </Link>
          </p>
        </div>

        {payroll.kind === "unavailable" ? (
          <div className="surface-card mt-12 p-6 sm:p-8" role="alert">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
              Payroll is unavailable right now
            </h2>
            <p className="mt-3 text-base leading-7 text-muted">Try again in a moment.</p>
          </div>
        ) : null}

        {payroll.kind === "denied" ? (
          <div className="surface-card mt-12 p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
              This page is for the admin
            </h2>
            <p className="mt-3 text-base leading-7 text-muted">
              Payroll is not part of the employee task list.
            </p>
          </div>
        ) : null}

        {payroll.kind === "ready" ? (
          <div className="surface-card mt-12 p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">Pay cycle</h2>
            <p className="mt-3 max-w-2xl text-base leading-7 text-muted">
              Dates use Chicago time. Monthly pays on the last day of the month. Semi-monthly pays
              on the 15th and the last day of the month.
            </p>
            <CycleForm cycle={payroll.cycle} />
          </div>
        ) : null}

        {payroll.kind === "ready" && payroll.cycle ? (
          <div className="mt-8 grid gap-4">
            {payroll.directoryError ? (
              <p className="text-base leading-7 text-muted" role="alert">
                Employee names could not be loaded.
              </p>
            ) : null}
            {payroll.groups.length === 0 ? (
              <div className="surface-card p-6 sm:p-8">
                <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">Nothing unpaid</h2>
                <p className="mt-3 text-base leading-7 text-muted">
                  There are no unpaid fixed prices or uncleared timesheet amounts right now.
                </p>
              </div>
            ) : (
              payroll.groups.map((group) => (
                <article key={group.key} className="surface-card p-6 sm:p-8">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0">
                      <p className="break-all text-base font-medium text-ink">{group.employee}</p>
                      <p className="mt-2 font-mono text-xs uppercase tracking-[0.08em] text-accent">
                        Pay on {group.payDate}
                      </p>
                    </div>
                    <p className="text-2xl font-semibold tracking-[-0.03em] text-ink">{group.total}</p>
                  </div>
                  <ul className="mt-6 flex list-none flex-col divide-y divide-border p-0">
                    {group.lines.map((line) => (
                      <li
                        key={line.id}
                        className="flex flex-col gap-1 py-4 first:pt-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                      >
                        <p className="break-words text-base leading-7 text-ink">{line.task}</p>
                        <p className="text-base font-medium text-ink">{line.amount}</p>
                      </li>
                    ))}
                  </ul>
                </article>
              ))
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
