import Link from "next/link";
import { CycleForm } from "@/app/work/(private)/payroll/cycle-form";
import { DateForm } from "@/app/work/(private)/payroll/date-form";
import { DetailForm } from "@/app/work/(private)/payroll/detail-form";
import { requireWorkSession } from "@/lib/work/guard";
import { loadPayroll, type PayrollDetail, type PayrollPayment } from "@/lib/work/payroll";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function PayrollPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; day?: string }>;
}) {
  const user = await requireWorkSession();
  const params = await searchParams;
  const payroll = await loadPayroll(user.id, params.month ?? "", params.day ?? "");
  const selectedDay =
    payroll.kind === "ready"
      ? payroll.weeks.flat().find((day) => day.key === payroll.selectedDay)
      : undefined;
  const selected = selectedDay?.payments ?? [];
  const selectedDetails = selectedDay?.details ?? [];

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
                Add a payment detail with a purpose, an amount, a payment date, and the pay
                cycle. The calendar shows which payment and detail are on which day.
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
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">Pay cycles</h2>
            <p className="mt-3 max-w-2xl text-base leading-7 text-muted">
              Dates use Chicago time. Adding a detail sets one time, monthly, or semi-monthly
              for that payment date. A one-time payment uses that date and does not repeat.
              Save cycle changes the kind and payment date. Remove deletes that cycle. You can
              still pick another date for a payment.
            </p>
            <CycleForm cycles={payroll.cycles} />
          </div>
        ) : null}

        {payroll.kind === "ready" ? (
          <div className="surface-card mt-8 p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">Payment details</h2>
            <p className="mt-3 max-w-2xl text-base leading-7 text-muted">
              Add a purpose, an amount, a payment date, and the pay cycle. The detail appears
              here and on its calendar day.
            </p>
            {payroll.details.length === 0 ? (
              <p className="mt-4 text-base leading-7 text-muted">No payment details yet.</p>
            ) : (
              <ul className="mt-6 flex list-none flex-col gap-4 p-0">
                {payroll.details.map((detail) => (
                  <DetailItem key={detail.id} detail={detail} />
                ))}
              </ul>
            )}
            <DetailForm payDate={payroll.selectedDay} />
          </div>
        ) : null}

        {payroll.kind === "ready" ? (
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
                      {day.details.length > 0 ? (
                        <span className="mt-1 block text-xs leading-4 text-ink">
                          {day.details.length}{" "}
                          {day.details.length === 1 ? "detail" : "details"}
                        </span>
                      ) : null}
                      <span className="mt-1 hidden sm:block">
                        {day.payments.slice(0, 2).map((payment) => (
                          <span key={payment.key} className="mt-1 block truncate text-xs leading-4 text-muted">
                            {payment.amount}
                          </span>
                        ))}
                        {day.details.slice(0, 2).map((detail) => (
                          <span key={detail.id} className="mt-1 block truncate text-xs leading-4 text-muted">
                            {detail.purpose}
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
                  {payroll.otherMonthCount === 1 ? "item is" : "items are"} on another month.
                </p>
              ) : null}
            </div>

            <div className="surface-card p-6 sm:p-8">
              <h2 className="text-xl font-semibold tracking-[-0.03em] text-ink">
                {payroll.selectedLabel}
              </h2>
              {selected.length === 0 && selectedDetails.length === 0 ? (
                <p className="mt-3 text-base leading-7 text-muted">No payment is on this day.</p>
              ) : (
                <ul className="mt-6 flex list-none flex-col gap-6 p-0">
                  {selected.map((payment) => (
                    <PaymentItem key={payment.key} payment={payment} />
                  ))}
                  {selectedDetails.map((detail) => (
                    <DetailItem key={detail.id} detail={detail} />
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

function DetailItem({ detail }: { detail: PayrollDetail }) {
  return (
    <li className="flex flex-col gap-2 border-t border-border pt-4 first:border-t-0 first:pt-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="break-words text-base font-medium text-ink">{detail.purpose}</p>
        <p className="mt-1 font-mono text-xs uppercase tracking-[0.08em] text-accent">
          Pay on {detail.payDate}
        </p>
      </div>
      <p className="text-2xl font-semibold tracking-[-0.03em] text-ink">{detail.amount}</p>
    </li>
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
