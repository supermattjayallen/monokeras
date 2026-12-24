import Link from "next/link";
import { CycleForm } from "@/app/work/(private)/payroll/cycle-form";
import { DateForm } from "@/app/work/(private)/payroll/date-form";
import { requireWorkSession } from "@/lib/work/guard";
import { loadPayroll, type PayrollPayment } from "@/lib/work/payroll";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function PayrollPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; day?: string }>;
}) {
  const user = await requireWorkSession();
  const params = await searchParams;
  const payroll = await loadPayroll(user.id, params.month ?? "", params.day ?? "");
  const selected =
    payroll.kind === "ready"
      ? payroll.weeks.flat().find((day) => day.key === payroll.selectedDay)?.payments ?? []
      : [];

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
                The cycle schedules each unpaid payment. The calendar shows which payment is on
                which day, and you can pick a different payment date.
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
              Dates use Chicago time. Monthly schedules the last day of the month. Semi-monthly
              schedules the 15th and the last day of the month. You can still pick another payment
              date.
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

            <div className="surface-card p-4 sm:p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">{payroll.monthLabel}</h2>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href={`/work/payroll?month=${payroll.previousMonth}`}
                    className="btn btn-secondary"
                  >
                    Previous month
                  </Link>
                  <Link href={`/work/payroll?month=${payroll.nextMonth}`} className="btn btn-secondary">
                    Next month
                  </Link>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-7 gap-1 sm:gap-2" role="grid" aria-label="Payment calendar">
                {weekdays.map((weekday) => (
                  <p
                    key={weekday}
                    className="px-1 text-center font-mono text-[0.65rem] uppercase tracking-[0.08em] text-muted sm:text-xs"
                  >
                    {weekday}
                  </p>
                ))}
                {payroll.weeks.flat().map((day) =>
                  day.inMonth ? (
                    <Link
                      key={day.key}
                      href={`/work/payroll?month=${payroll.monthKey}&day=${day.key}`}
                      aria-current={day.key === payroll.selectedDay ? "date" : undefined}
                      className={`min-h-16 rounded-[var(--radius)] border p-1.5 sm:min-h-24 sm:p-2 ${
                        day.key === payroll.selectedDay
                          ? "border-ink bg-accent-soft/70"
                          : "border-border bg-surface"
                      }`}
                    >
                      <span className="block text-sm font-medium text-ink">{day.day}</span>
                      {day.payments.length > 0 ? (
                        <span className="mt-1 block text-xs leading-4 text-ink">
                          {day.payments.length}{" "}
                          {day.payments.length === 1 ? "payment" : "payments"}
                        </span>
                      ) : null}
                      <span className="mt-1 hidden sm:block">
                        {day.payments.slice(0, 2).map((payment) => (
                          <span key={payment.key} className="mt-1 block truncate text-xs leading-4 text-muted">
                            {payment.amount}
                          </span>
                        ))}
                      </span>
                    </Link>
                  ) : (
                    <div key={day.key} className="min-h-16 sm:min-h-24" />
                  ),
                )}
              </div>
              {payroll.otherMonthCount > 0 ? (
                <p className="mt-4 text-sm leading-6 text-muted">
                  {payroll.otherMonthCount}{" "}
                  {payroll.otherMonthCount === 1 ? "payment is" : "payments are"} on another month.
                </p>
              ) : null}
            </div>

            <div className="surface-card p-6 sm:p-8">
              <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
                {payroll.selectedLabel}
              </h2>
              {selected.length === 0 ? (
                <p className="mt-3 text-base leading-7 text-muted">No payment is on this day.</p>
              ) : (
                <ul className="mt-6 flex list-none flex-col gap-6 p-0">
                  {selected.map((payment) => (
                    <PaymentItem key={payment.key} payment={payment} />
                  ))}
                </ul>
              )}
            </div>

            {payroll.payments.length === 0 ? (
              <div className="surface-card p-6 sm:p-8">
                <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">Nothing unpaid</h2>
                <p className="mt-3 text-base leading-7 text-muted">
                  There are no unpaid fixed prices or uncleared timesheet amounts right now.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function PaymentItem({ payment }: { payment: PayrollPayment }) {
  return (
    <li className="border-t border-border pt-6 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="break-all text-base font-medium text-ink">{payment.employee}</p>
          <p className="mt-1 break-words text-base leading-7 text-ink">{payment.task}</p>
          <p className="mt-2 font-mono text-xs uppercase tracking-[0.08em] text-accent">
            Scheduled {payment.scheduledDate}
          </p>
        </div>
        <p className="text-2xl font-semibold tracking-[-0.03em] text-ink">{payment.amount}</p>
      </div>
      <DateForm
        paymentKey={payment.key}
        payDateKey={payment.payDateKey}
        scheduledDateKey={payment.scheduledDateKey}
        scheduledDate={payment.scheduledDate}
      />
    </li>
  );
}
