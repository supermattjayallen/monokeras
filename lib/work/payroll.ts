import { readStaffAccess } from "@/lib/staff/profile";
import { createServiceClient } from "@/lib/supabase/service";
import { loadDirectory } from "@/lib/work/directory";

export type PayCycle = "monthly" | "semi-monthly";

export type PayrollLine = {
  id: string;
  task: string;
  amount: string;
};

export type PayrollGroup = {
  key: string;
  employee: string;
  payDate: string;
  payDateKey: string;
  lines: PayrollLine[];
  total: string;
};

export type PayrollPage =
  | { kind: "unavailable" }
  | { kind: "denied" }
  | {
      kind: "ready";
      cycle: PayCycle | null;
      groups: PayrollGroup[];
      directoryError: boolean;
    };

type Service = NonNullable<ReturnType<typeof createServiceClient>>;

type OwedLine = {
  id: string;
  employeeId: string;
  task: string;
  cents: number;
  owedAt: string;
};

export async function loadPayroll(actorId: string): Promise<PayrollPage> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return { kind: "unavailable" };
  if (!access?.isAdmin) return { kind: "denied" };

  const supabase = createServiceClient();
  if (!supabase) return { kind: "unavailable" };

  const cycle = await readCycle(supabase);
  if (cycle === "unavailable") return { kind: "unavailable" };

  const directory = await loadDirectory(supabase);
  const emails = new Map<string, string>();
  let directoryError = false;
  if ("error" in directory) {
    directoryError = true;
  } else {
    for (const person of directory.people) emails.set(person.id, person.email);
  }

  if (!cycle) {
    return { kind: "ready", cycle: null, groups: [], directoryError };
  }

  const lines = await loadOwedLines(supabase, cycle);
  if (!lines) return { kind: "unavailable" };

  const grouped = new Map<string, { employeeId: string; payDateKey: string; lines: PayrollLine[]; cents: number }>();
  for (const line of lines) {
    const payDateKey = paymentDateKey(line.owedAt, cycle);
    if (!payDateKey) continue;
    const key = `${line.employeeId}:${payDateKey}`;
    const group = grouped.get(key) ?? {
      employeeId: line.employeeId,
      payDateKey,
      lines: [],
      cents: 0,
    };
    group.lines.push({ id: line.id, task: line.task, amount: formatMoney(line.cents) });
    group.cents += line.cents;
    grouped.set(key, group);
  }

  const groups = [...grouped.values()]
    .map((group) => ({
      key: `${group.employeeId}:${group.payDateKey}`,
      employee: emails.get(group.employeeId) ?? "Employee",
      payDate: formatPayDate(group.payDateKey),
      payDateKey: group.payDateKey,
      lines: group.lines,
      total: formatMoney(group.cents),
    }))
    .sort((left, right) => {
      if (left.payDateKey !== right.payDateKey) return left.payDateKey < right.payDateKey ? -1 : 1;
      return left.employee.localeCompare(right.employee);
    });

  return { kind: "ready", cycle, groups, directoryError };
}

export async function savePayCycle(actorId: string, cycleText: string): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Payroll is unavailable right now.";
  if (!access?.isAdmin) return "You cannot set the pay cycle.";
  if (cycleText !== "monthly" && cycleText !== "semi-monthly") return "Choose monthly or semi-monthly.";

  const supabase = createServiceClient();
  if (!supabase) return "Payroll is unavailable right now.";

  const saved = await supabase.from("payroll_settings").upsert({
    id: "default",
    cycle: cycleText,
    updated_at: new Date().toISOString(),
    updated_by: actorId,
  });
  if (saved.error) return "The pay cycle could not be saved.";
  return null;
}

async function readCycle(supabase: Service): Promise<PayCycle | null | "unavailable"> {
  const { data, error } = await supabase
    .from("payroll_settings")
    .select("cycle")
    .eq("id", "default")
    .maybeSingle();
  if (error) return "unavailable";
  if (!data) return null;
  if (data.cycle === "monthly" || data.cycle === "semi-monthly") return data.cycle;
  return "unavailable";
}

async function loadOwedLines(supabase: Service, cycle: PayCycle): Promise<OwedLine[] | null> {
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
  const hoursByKey = new Map<string, { employeeId: string; taskId: string; title: string; cents: number; owedAt: string }>();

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
        lines.push({
          id: `${id}:${employeeId}`,
          employeeId,
          task: title,
          cents: toCents(price),
          owedAt,
        });
      }
    }

    if (record.billing === "timesheet") {
      const rate = readMoney(record.hourly_rate);
      if (rate === null) continue;
      for (const hour of hours.get(id) ?? []) {
        const payKey = `${hour.employeeId}:${id}:${paymentDateKey(hour.createdAt, cycle) ?? ""}`;
        const current = hoursByKey.get(payKey);
        const cents = lineCents(hour.hours, rate);
        if (current) {
          current.cents += cents;
          if (hour.createdAt < current.owedAt) current.owedAt = hour.createdAt;
        } else {
          hoursByKey.set(payKey, {
            employeeId: hour.employeeId,
            taskId: id,
            title,
            cents,
            owedAt: hour.createdAt,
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

function paymentDateKey(iso: string, cycle: PayCycle): string | null {
  const parts = chicagoParts(iso);
  if (!parts) return null;
  const scheduled = scheduledPayDate(parts, cycle);
  const today = chicagoParts(new Date().toISOString());
  if (!today) return scheduled;
  const todayKey = dateKey(today);
  if (scheduled >= todayKey) return scheduled;
  return scheduledPayDate(today, cycle);
}

function scheduledPayDate(
  parts: { year: number; month: number; day: number },
  cycle: PayCycle,
): string {
  const last = lastDay(parts.year, parts.month);
  const day = cycle === "monthly" || parts.day > 15 ? last : 15;
  return `${parts.year}-${pad(parts.month)}-${pad(day)}`;
}

function dateKey(parts: { year: number; month: number; day: number }): string {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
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
