import { readStaffAccess } from "@/lib/staff/profile";
import { createServiceClient } from "@/lib/supabase/service";
import { loadDirectory } from "@/lib/work/directory";

export type PayCycle = "monthly" | "semi-monthly" | "one-time";

export type PayrollCycle = {
  id: string;
  kind: PayCycle;
  payDate: string;
  payDateKey: string;
};

export type PayrollPayment = {
  key: string;
  employee: string;
  task: string;
  amount: string;
  scheduledDate: string;
  scheduledDateKey: string;
  payDate: string;
  payDateKey: string;
  chosen: boolean;
};

export type PayrollDetail = {
  id: string;
  purpose: string;
  amount: string;
  payDate: string;
  payDateKey: string;
};

export type PayrollCalendarDay = {
  key: string;
  day: number;
  inMonth: boolean;
  payments: PayrollPayment[];
  details: PayrollDetail[];
};

export type PayrollPage =
  | { kind: "unavailable" }
  | { kind: "denied" }
  | {
      kind: "ready";
      cycles: PayrollCycle[];
      payments: PayrollPayment[];
      details: PayrollDetail[];
      monthKey: string;
      monthLabel: string;
      previousMonth: string;
      nextMonth: string;
      selectedDay: string;
      selectedLabel: string;
      weeks: PayrollCalendarDay[][];
      otherMonthCount: number;
      directoryError: boolean;
    };

type Service = NonNullable<ReturnType<typeof createServiceClient>>;

type OwedLine = {
  id: string;
  employeeId: string;
  task: string;
  cents: number;
  owedAt: string;
  scheduledDateKey: string;
};

export async function loadPayroll(
  actorId: string,
  monthText: string,
  dayText: string,
): Promise<PayrollPage> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return { kind: "unavailable" };
  if (!access?.isAdmin) return { kind: "denied" };

  const supabase = createServiceClient();
  if (!supabase) return { kind: "unavailable" };

  const cycles = await readCycles(supabase);
  if (!cycles) return { kind: "unavailable" };

  const directory = await loadDirectory(supabase);
  const emails = new Map<string, string>();
  let directoryError = false;
  if ("error" in directory) {
    directoryError = true;
  } else {
    for (const person of directory.people) emails.set(person.id, person.email);
  }

  const today = chicagoParts(new Date().toISOString());
  if (!today) return { kind: "unavailable" };
  const month = readMonth(monthText) ?? { year: today.year, month: today.month };
  const monthKey = `${month.year}-${pad(month.month)}`;

  const details = await readDetails(supabase);
  if (!details) return { kind: "unavailable" };

  const repeating = cycles.filter((cycle) => cycle.kind !== "one-time");
  if (repeating.length === 0) {
    return emptyReady(cycles, details, month, today, directoryError);
  }

  const lines = await loadOwedLines(supabase, repeating);
  const chosen = await readChosenDates(supabase);
  if (!lines || !chosen) return { kind: "unavailable" };

  const payments = lines
    .map((line) => {
      const scheduledDateKey = line.scheduledDateKey;
      if (!scheduledDateKey) return null;
      const override = chosen.get(line.id);
      const payDateKey = override ?? scheduledDateKey;
      return {
        key: line.id,
        employee: emails.get(line.employeeId) ?? "Employee",
        task: line.task,
        amount: formatMoney(line.cents),
        scheduledDate: formatPayDate(scheduledDateKey),
        scheduledDateKey,
        payDate: formatPayDate(payDateKey),
        payDateKey,
        chosen: Boolean(override),
      };
    })
    .filter((payment): payment is PayrollPayment => payment !== null)
    .sort((left, right) => {
      if (left.payDateKey !== right.payDateKey) return left.payDateKey < right.payDateKey ? -1 : 1;
      if (left.employee !== right.employee) return left.employee.localeCompare(right.employee);
      return left.task.localeCompare(right.task);
    });

  const selectedDay = readDay(dayText, month) ?? defaultDay(month, today, payments, details);
  const weeks = buildWeeks(month, payments, details);
  const otherMonthCount =
    payments.filter((payment) => !payment.payDateKey.startsWith(monthKey)).length +
    details.filter((detail) => !detail.payDateKey.startsWith(monthKey)).length;

  return {
    kind: "ready",
    cycles,
    payments,
    details,
    monthKey,
    monthLabel: formatMonth(month.year, month.month),
    previousMonth: shiftMonth(month, -1),
    nextMonth: shiftMonth(month, 1),
    selectedDay,
    selectedLabel: formatPayDate(selectedDay),
    weeks,
    otherMonthCount,
    directoryError,
  };
}

export async function editPayCycle(
  actorId: string,
  cycleId: string,
  cycleText: string,
  payDate: string,
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Payroll is unavailable right now.";
  if (!access?.isAdmin) return "You cannot edit a pay cycle.";
  if (!/^[0-9a-f-]{36}$/.test(cycleId)) return "That pay cycle could not be saved.";
  if (cycleText !== "monthly" && cycleText !== "semi-monthly" && cycleText !== "one-time") {
    return "Choose one time, monthly, or semi-monthly.";
  }
  if (!validDateKey(payDate)) return "Choose a payment date.";

  const supabase = createServiceClient();
  if (!supabase) return "Payroll is unavailable right now.";

  const current = await supabase.from("payroll_cycles").select("id").eq("id", cycleId).limit(1);
  if (current.error) return "The pay cycle could not be saved.";
  if (!current.data?.length) return "That pay cycle could not be saved.";

  const clash = await supabase
    .from("payroll_cycles")
    .select("id")
    .eq("kind", cycleText)
    .eq("pay_date", payDate)
    .neq("id", cycleId)
    .limit(1);
  if (clash.error) return "The pay cycle could not be saved.";
  if (clash.data?.length) return "That pay cycle is already saved.";

  const saved = await supabase
    .from("payroll_cycles")
    .update({ kind: cycleText, pay_date: payDate })
    .eq("id", cycleId);
  if (saved.error) return "The pay cycle could not be saved.";
  return null;
}

export async function removePayCycle(actorId: string, cycleId: string): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Payroll is unavailable right now.";
  if (!access?.isAdmin) return "You cannot remove a pay cycle.";
  if (!/^[0-9a-f-]{36}$/.test(cycleId)) return "That pay cycle could not be removed.";

  const supabase = createServiceClient();
  if (!supabase) return "Payroll is unavailable right now.";

  const removed = await supabase.from("payroll_cycles").delete().eq("id", cycleId);
  if (removed.error) return "The pay cycle could not be removed.";
  return null;
}

export async function addPaymentDetail(
  actorId: string,
  purposeText: string,
  amountText: string,
  payDate: string,
  cycleText: string,
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Payroll is unavailable right now.";
  if (!access?.isAdmin) return "You cannot add a payment detail.";
  const purpose = purposeText.trim();
  if (!purpose || purpose.length > 200) return "Enter a purpose.";
  const amount = parseAmount(amountText);
  if (amount === null || amount <= 0) return "Enter an amount in dollars, such as 150 or 150.00.";
  if (!validDateKey(payDate)) return "Choose a payment date.";
  if (cycleText !== "monthly" && cycleText !== "semi-monthly" && cycleText !== "one-time") {
    return "Choose one time, monthly, or semi-monthly.";
  }

  const supabase = createServiceClient();
  if (!supabase) return "Payroll is unavailable right now.";

  const existing = await supabase
    .from("payroll_cycles")
    .select("id")
    .eq("kind", cycleText)
    .eq("pay_date", payDate)
    .limit(1);
  if (existing.error) return "The pay cycle could not be set.";

  let createdCycleId = "";
  if (!existing.data?.length) {
    const cycle = await supabase
      .from("payroll_cycles")
      .insert({
        kind: cycleText,
        pay_date: payDate,
        created_by: actorId,
      })
      .select("id")
      .single();
    if (cycle.error || !cycle.data?.id) return "The pay cycle could not be set.";
    createdCycleId = cycle.data.id;
  }

  const saved = await supabase.from("payroll_details").insert({
    purpose,
    amount,
    pay_date: payDate,
    created_by: actorId,
  });
  if (saved.error) {
    if (createdCycleId) await supabase.from("payroll_cycles").delete().eq("id", createdCycleId);
    return "The payment detail could not be added.";
  }
  return null;
}

export async function savePaymentDate(
  actorId: string,
  paymentKey: string,
  payDate: string,
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Payroll is unavailable right now.";
  if (!access?.isAdmin) return "You cannot set a payment date.";
  if (!validPaymentKey(paymentKey)) return "That payment could not be updated.";
  if (!validDateKey(payDate)) return "Choose a payment date.";

  const supabase = createServiceClient();
  if (!supabase) return "Payroll is unavailable right now.";

  const cycles = await readCycles(supabase);
  const repeating = cycles?.filter((cycle) => cycle.kind !== "one-time") ?? [];
  if (!cycles || repeating.length === 0) return "Payroll is unavailable right now.";
  const lines = await loadOwedLines(supabase, repeating);
  if (!lines) return "Payroll is unavailable right now.";
  const line = lines.find((item) => item.id === paymentKey);
  if (!line) return "That payment is no longer unpaid.";

  const scheduled = line.scheduledDateKey;
  if (scheduled && payDate === scheduled) {
    const cleared = await supabase.from("payroll_payment_dates").delete().eq("payment_key", paymentKey);
    if (cleared.error) return "The payment date could not be saved.";
    return null;
  }

  const saved = await supabase.from("payroll_payment_dates").upsert({
    payment_key: paymentKey,
    pay_date: payDate,
    updated_at: new Date().toISOString(),
    updated_by: actorId,
  });
  if (saved.error) return "The payment date could not be saved.";
  return null;
}

function emptyReady(
  cycles: PayrollCycle[],
  details: PayrollDetail[],
  month: { year: number; month: number },
  today: { year: number; month: number; day: number },
  directoryError: boolean,
): PayrollPage {
  const selectedDay = defaultDay(month, today, [], details);
  const monthKey = `${month.year}-${pad(month.month)}`;
  return {
    kind: "ready",
    cycles,
    payments: [],
    details,
    monthKey,
    monthLabel: formatMonth(month.year, month.month),
    previousMonth: shiftMonth(month, -1),
    nextMonth: shiftMonth(month, 1),
    selectedDay,
    selectedLabel: formatPayDate(selectedDay),
    weeks: buildWeeks(month, [], details),
    otherMonthCount: details.filter((detail) => !detail.payDateKey.startsWith(monthKey)).length,
    directoryError,
  };
}

async function readDetails(supabase: Service): Promise<PayrollDetail[] | null> {
  const { data, error } = await supabase
    .from("payroll_details")
    .select("id, purpose, amount, pay_date")
    .order("pay_date", { ascending: true });
  if (error || !data) return null;
  const details: PayrollDetail[] = [];
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : "";
    const purpose = typeof record.purpose === "string" ? record.purpose.trim() : "";
    const amount = readMoney(record.amount);
    const payDateKey = typeof record.pay_date === "string" ? record.pay_date.slice(0, 10) : "";
    if (!id || !purpose || amount === null || amount <= 0 || !validDateKey(payDateKey)) continue;
    details.push({
      id,
      purpose,
      amount: formatMoney(toCents(amount)),
      payDate: formatPayDate(payDateKey),
      payDateKey,
    });
  }
  return details;
}

function parseAmount(value: string): number | null {
  const trimmed = value.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 9_999_999_999.99) return null;
  return amount;
}

async function readCycles(supabase: Service): Promise<PayrollCycle[] | null> {
  const { data, error } = await supabase
    .from("payroll_cycles")
    .select("id, kind, pay_date")
    .order("pay_date", { ascending: true });
  if (error || !data) return null;
  const cycles: PayrollCycle[] = [];
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : "";
    const kind =
      record.kind === "monthly" || record.kind === "semi-monthly" || record.kind === "one-time"
        ? record.kind
        : null;
    const payDateKey = typeof record.pay_date === "string" ? record.pay_date.slice(0, 10) : "";
    if (!id || !kind || !validDateKey(payDateKey)) continue;
    cycles.push({
      id,
      kind,
      payDate: formatPayDate(payDateKey),
      payDateKey,
    });
  }
  return cycles;
}

async function readChosenDates(supabase: Service): Promise<Map<string, string> | null> {
  const { data, error } = await supabase.from("payroll_payment_dates").select("payment_key, pay_date");
  if (error || !data) return null;
  const chosen = new Map<string, string>();
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const key = typeof record.payment_key === "string" ? record.payment_key : "";
    const payDate = typeof record.pay_date === "string" ? record.pay_date.slice(0, 10) : "";
    if (!key || !validDateKey(payDate)) continue;
    chosen.set(key, payDate);
  }
  return chosen;
}

async function loadOwedLines(supabase: Service, cycles: PayrollCycle[]): Promise<OwedLine[] | null> {
  const tasks = await supabase
    .from("tasks")
    .select("id, title, assignee_id, created_at, price, billing, paid_at, hourly_rate");
  if (tasks.error || !tasks.data) return null;

  const taskIds = tasks.data
    .map((row) => (row && typeof row === "object" && typeof row.id === "string" ? row.id : ""))
    .filter(Boolean);
  const assignees = await loadAssignments(supabase, taskIds);
  if (!assignees) return null;
  const hours = await loadHourRows(supabase, taskIds);
  if (!hours) return null;

  const lines: OwedLine[] = [];
  const hoursByKey = new Map<
    string,
    { employeeId: string; title: string; cents: number; owedAt: string; scheduledDateKey: string }
  >();

  for (const row of tasks.data) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : "";
    const title = typeof record.title === "string" ? record.title.trim() : "";
    const createdAt = typeof record.created_at === "string" ? record.created_at : "";
    if (!id || !title || !createdAt) continue;

    const members = new Map(assignees.get(id) ?? []);
    if (typeof record.assignee_id === "string" && record.assignee_id && !members.has(record.assignee_id)) {
      members.set(record.assignee_id, createdAt);
    }

    if (record.billing === "fixed" && record.paid_at == null) {
      const price = readMoney(record.price);
      if (price === null) continue;
      for (const [employeeId, owedAt] of members) {
        const cycle = cycleFor(owedAt, cycles);
        if (!cycle) continue;
        lines.push({
          id: `fixed:${id}:${employeeId}`,
          employeeId,
          task: title,
          cents: toCents(price),
          owedAt,
          scheduledDateKey: cycle.payDateKey,
        });
      }
    }

    if (record.billing === "timesheet") {
      const rate = readMoney(record.hourly_rate);
      if (rate === null) continue;
      for (const hour of hours.get(id) ?? []) {
        const cycle = cycleFor(hour.createdAt, cycles);
        if (!cycle) continue;
        const payKey = `timesheet:${id}:${hour.employeeId}:${cycle.id}`;
        const current = hoursByKey.get(payKey);
        const cents = lineCents(hour.hours, rate);
        if (current) {
          current.cents += cents;
          if (hour.createdAt < current.owedAt) current.owedAt = hour.createdAt;
        } else {
          hoursByKey.set(payKey, {
            employeeId: hour.employeeId,
            title,
            cents,
            owedAt: hour.createdAt,
            scheduledDateKey: cycle.payDateKey,
          });
        }
      }
    }
  }

  for (const [key, hour] of hoursByKey) {
    lines.push({
      id: key,
      employeeId: hour.employeeId,
      task: hour.title,
      cents: hour.cents,
      owedAt: hour.owedAt,
      scheduledDateKey: hour.scheduledDateKey,
    });
  }

  return lines;
}

async function loadAssignments(
  supabase: Service,
  taskIds: string[],
): Promise<Map<string, Map<string, string>> | null> {
  const grouped = new Map<string, Map<string, string>>();
  if (taskIds.length === 0) return grouped;
  const { data, error } = await supabase
    .from("task_assignees")
    .select("task_id, employee_id, created_at")
    .in("task_id", taskIds);
  if (error || !data) return null;
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const taskId = typeof record.task_id === "string" ? record.task_id : "";
    const employeeId = typeof record.employee_id === "string" ? record.employee_id : "";
    const createdAt = typeof record.created_at === "string" ? record.created_at : "";
    if (!taskId || !employeeId || !createdAt) continue;
    const members = grouped.get(taskId) ?? new Map<string, string>();
    members.set(employeeId, createdAt);
    grouped.set(taskId, members);
  }
  return grouped;
}

async function loadHourRows(
  supabase: Service,
  taskIds: string[],
): Promise<Map<string, { employeeId: string; hours: number; createdAt: string }[]> | null> {
  const grouped = new Map<string, { employeeId: string; hours: number; createdAt: string }[]>();
  if (taskIds.length === 0) return grouped;
  const { data, error } = await supabase
    .from("task_hours")
    .select("task_id, employee_id, hours, created_at")
    .in("task_id", taskIds);
  if (error || !data) return null;
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const taskId = typeof record.task_id === "string" ? record.task_id : "";
    const employeeId = typeof record.employee_id === "string" ? record.employee_id : "";
    const createdAt = typeof record.created_at === "string" ? record.created_at : "";
    const hours = readMoney(record.hours);
    if (!taskId || !employeeId || !createdAt || hours === null || hours <= 0) continue;
    const list = grouped.get(taskId) ?? [];
    list.push({ employeeId, hours, createdAt });
    grouped.set(taskId, list);
  }
  return grouped;
}

function cycleFor(iso: string, cycles: PayrollCycle[]): PayrollCycle | null {
  const parts = chicagoParts(iso);
  if (!parts || cycles.length === 0) return null;
  const day = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
  const upcoming = cycles
    .filter((cycle) => cycle.payDateKey >= day)
    .sort((left, right) => (left.payDateKey < right.payDateKey ? -1 : 1));
  if (upcoming[0]) return upcoming[0];
  return [...cycles].sort((left, right) => (left.payDateKey < right.payDateKey ? 1 : -1))[0] ?? null;
}

function chicagoParts(iso: string): { year: number; month: number; day: number } | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

function lastDay(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function formatPayDate(key: string): string {
  const [year, month, day] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatMonth(year: number, month: number): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function readMoney(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const amount = Number(value);
    if (Number.isFinite(amount)) return amount;
  }
  return null;
}

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

function lineCents(hours: number, rate: number): number {
  return Math.round(hours * rate * 100);
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function readMonth(value: string): { year: number; month: number } | null {
  if (!/^\d{4}-\d{2}$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  if (month < 1 || month > 12) return null;
  return { year, month };
}

function readDay(value: string, month: { year: number; month: number }): string | null {
  if (!validDateKey(value)) return null;
  if (!value.startsWith(`${month.year}-${pad(month.month)}-`)) return null;
  return value;
}

function validDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function validPaymentKey(value: string): boolean {
  return /^(fixed:[0-9a-f-]{36}:[0-9a-f-]{36}|timesheet:[0-9a-f-]{36}:[0-9a-f-]{36}:[0-9a-f-]{36})$/.test(value);
}

function defaultDay(
  month: { year: number; month: number },
  today: { year: number; month: number; day: number },
  payments: PayrollPayment[],
  details: PayrollDetail[],
): string {
  const monthKey = `${month.year}-${pad(month.month)}`;
  if (today.year === month.year && today.month === month.month) {
    return `${monthKey}-${pad(today.day)}`;
  }
  const firstPayment = payments.find((payment) => payment.payDateKey.startsWith(monthKey));
  if (firstPayment) return firstPayment.payDateKey;
  const firstDetail = details.find((detail) => detail.payDateKey.startsWith(monthKey));
  return firstDetail?.payDateKey ?? `${monthKey}-01`;
}

function shiftMonth(month: { year: number; month: number }, delta: number): string {
  const date = new Date(Date.UTC(month.year, month.month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
}

function buildWeeks(
  month: { year: number; month: number },
  payments: PayrollPayment[],
  details: PayrollDetail[],
): PayrollCalendarDay[][] {
  const byDay = new Map<string, PayrollPayment[]>();
  for (const payment of payments) {
    const list = byDay.get(payment.payDateKey) ?? [];
    list.push(payment);
    byDay.set(payment.payDateKey, list);
  }
  const detailsByDay = new Map<string, PayrollDetail[]>();
  for (const detail of details) {
    const list = detailsByDay.get(detail.payDateKey) ?? [];
    list.push(detail);
    detailsByDay.set(detail.payDateKey, list);
  }

  const firstWeekday = new Date(Date.UTC(month.year, month.month - 1, 1)).getUTCDay();
  const daysInMonth = lastDay(month.year, month.month);
  const cells: PayrollCalendarDay[] = [];
  for (let index = 0; index < firstWeekday; index += 1) {
    cells.push({ key: `pad-${index}`, day: 0, inMonth: false, payments: [], details: [] });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${month.year}-${pad(month.month)}-${pad(day)}`;
    cells.push({
      key,
      day,
      inMonth: true,
      payments: byDay.get(key) ?? [],
      details: detailsByDay.get(key) ?? [],
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ key: `pad-end-${cells.length}`, day: 0, inMonth: false, payments: [], details: [] });
  }

  const weeks: PayrollCalendarDay[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}
