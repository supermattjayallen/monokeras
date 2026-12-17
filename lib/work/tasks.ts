import { readStaffAccess } from "@/lib/staff/profile";
import { createServiceClient } from "@/lib/supabase/service";
import { loadDirectory, type DirectoryPerson } from "@/lib/work/directory";
import { isUuid } from "@/lib/work/ids";

export type TaskBilling = "fixed" | "timesheet";

export type HourEntry = {
  id: string;
  label: string;
};

export type TaskItem = {
  id: string;
  title: string;
  details: string;
  assigneeEmail: string | null;
  status: "open" | "done";
  createdLabel: string;
  billing: TaskBilling;
  priceLabel: string | null;
  rateLabel: string | null;
  priceAmount: number | null;
  rateAmount: number | null;
  hourEntries: HourEntry[];
  hoursTotalLabel: string | null;
  paid: boolean;
  assigned: boolean;
  mine: boolean;
  available: boolean;
};

export type UnpaidTotal = {
  money: string;
};

export type Workspace =
  | { kind: "unavailable" }
  | { kind: "denied" }
  | {
      kind: "ready";
      isAdmin: boolean;
      canChoose: boolean;
      tasks: TaskItem[];
      unpaid: UnpaidTotal | null;
      people: DirectoryPerson[];
      directoryError: boolean;
    };

export async function loadWorkspace(actorId: string): Promise<Workspace> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return { kind: "unavailable" };

  const role = access?.role ?? "hiring";
  const isAdmin = access?.isAdmin === true;
  const canChoose = role === "employee" || role === "both";
  if (!isAdmin && !canChoose) return { kind: "denied" };
  if (!isUuid(actorId)) return { kind: "unavailable" };

  const supabase = createServiceClient();
  if (!supabase) return { kind: "unavailable" };

  const query = supabase
    .from("tasks")
    .select(
      "id, title, details, assignee_id, status, created_at, price, billing, paid_at, hourly_rate",
    )
    .order("created_at", { ascending: false });

  const { data, error } = await query;
  if (error || !data) return { kind: "unavailable" };

  let people: DirectoryPerson[] = [];
  let directoryError = false;
  const emails = new Map<string, string>();
  if (isAdmin) {
    const directory = await loadDirectory(supabase);
    if ("error" in directory) {
      directoryError = true;
    } else {
      people = directory.people;
      for (const person of people) emails.set(person.id, person.email);
    }
  }

  const drafts = data
    .map((row) => toTask(row, actorId, isAdmin ? emails : null))
    .filter((task): task is DraftTask => task !== null);
  const membership = await loadAssignees(
    supabase,
    drafts.map((task) => task.id),
  );
  if (!membership) return { kind: "unavailable" };
  for (const task of drafts) {
    applyMembership(task, membership.get(task.id) ?? [], actorId, isAdmin ? emails : null);
  }
  const timesheetIds = drafts
    .filter((task) => task.billing === "timesheet")
    .map((task) => task.id);
  const hours = await loadHours(supabase, timesheetIds, isAdmin ? null : actorId);
  if (!hours) return { kind: "unavailable" };

  let unpaidCents = 0;
  for (const task of drafts) {
    if (!task.mine) continue;
    if (task.billing === "fixed" && task.priceAmount !== null && !task.paid) {
      unpaidCents += toCents(task.priceAmount);
    }
    if (task.billing === "timesheet" && task.rateAmount !== null) {
      for (const entry of hours.get(task.id) ?? []) {
        if (entry.employeeId !== actorId) continue;
        unpaidCents += lineCents(entry.amount, task.rateAmount);
      }
    }
  }
  const unpaid = canChoose ? { money: formatPrice(unpaidCents / 100) } : null;

  const tasks = drafts
    .filter((task) => !(task.billing === "fixed" && task.status === "done" && task.paid))
    .sort(byChoiceOrder)
    .map((task) => {
    const showSheet = task.billing === "timesheet" && (task.mine || isAdmin);
    const visibleHours = showSheet
      ? (hours.get(task.id) ?? []).filter((entry) => isAdmin || entry.employeeId === actorId)
      : [];
    const total = visibleHours.reduce((sum, entry) => sum + entry.amount, 0);
    return {
      id: task.id,
      title: task.title,
      details: task.details,
      assigneeEmail: task.assigneeEmail,
      status: task.status,
      createdLabel: task.createdLabel,
      billing: task.billing,
      priceLabel: task.billing === "fixed" ? task.priceLabel : null,
      rateLabel: task.billing === "timesheet" ? task.rateLabel : null,
      priceAmount: task.priceAmount,
      rateAmount: task.rateAmount,
      hourEntries: visibleHours.map((entry) => {
        const who = isAdmin ? (emails.get(entry.employeeId) ?? "Employee") : null;
        const amount = formatHours(entry.amount);
        const when = formatWhen(entry.createdAt);
        return {
          id: entry.id,
          label: who ? `${amount} · ${who} · ${when}` : `${amount} · ${when}`,
        };
      }),
      hoursTotalLabel: visibleHours.length > 0 ? formatHours(total) : null,
      paid: task.paid,
      assigned: task.assigned,
      mine: task.mine,
      available: task.available,
    };
  });

  return { kind: "ready", isAdmin, canChoose, tasks, unpaid, people, directoryError };
}

export async function createWorkTask(
  actorId: string,
  input: { title: string; details: string; billing: string; price: string; rate: string },
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  if (!access?.isAdmin) return "You cannot add tasks.";

  const title = input.title.trim();
  const details = input.details.trim();
  const billing = parseBilling(input.billing);
  if (!title || title.length > 200) return "Enter a title of 200 characters or fewer.";
  if (details.length > 8000) return "Details are too long.";
  if (!billing) return "Choose a fixed price or a timesheet.";

  const price = billing === "fixed" ? parsePrice(input.price) : null;
  const hourlyRate = billing === "timesheet" ? parsePrice(input.rate) : null;
  if (billing === "fixed" && price === null) {
    return "Enter a price in dollars, such as 150 or 150.00.";
  }
  if (billing === "timesheet" && hourlyRate === null) {
    return "Enter an hourly rate in dollars, such as 25 or 25.00.";
  }

  const supabase = createServiceClient();
  if (!supabase) return "Tasks are unavailable right now.";

  const { error } = await supabase.from("tasks").insert({
    title,
    details,
    billing,
    price,
    hourly_rate: hourlyRate,
    assignee_id: null,
    created_by: actorId,
    status: "open",
  });
  if (error) return "The task could not be saved.";
  return null;
}

export async function updateWorkTask(
  actorId: string,
  input: {
    taskId: string;
    title: string;
    details: string;
    billing: string;
    price: string;
    rate: string;
  },
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  if (!access?.isAdmin) return "You cannot edit a task.";
  if (!isUuid(input.taskId)) return "That task was not found.";

  const title = input.title.trim();
  const details = input.details.trim();
  const billing = parseBilling(input.billing);
  if (!title || title.length > 200) return "Enter a title of 200 characters or fewer.";
  if (details.length > 8000) return "Details are too long.";
  if (!billing) return "Choose a fixed price or a timesheet.";

  const price = optionalMoney(input.price);
  const hourlyRate = optionalMoney(input.rate);
  if (billing === "fixed" && input.price.trim() && price === null) {
    return "Enter a price in dollars, such as 150 or 150.00.";
  }
  if (billing === "timesheet" && input.rate.trim() && hourlyRate === null) {
    return "Enter an hourly rate in dollars, such as 25 or 25.00.";
  }

  const supabase = createServiceClient();
  if (!supabase) return "Tasks are unavailable right now.";

  const existing = await supabase
    .from("tasks")
    .select("id, billing")
    .eq("id", input.taskId)
    .maybeSingle();
  if (existing.error) return "The task could not be saved.";
  if (!existing.data) return "That task was not found.";
  if (existing.data.billing !== "fixed" && existing.data.billing !== "timesheet") {
    return "That task could not be edited.";
  }

  if (existing.data.billing === "timesheet" && billing === "fixed") {
    const hours = await supabase
      .from("task_hours")
      .select("id", { count: "exact", head: true })
      .eq("task_id", input.taskId);
    if (hours.error) return "The task could not be saved.";
    if ((hours.count ?? 0) > 0) {
      return "Clear this timesheet before changing it to a fixed price.";
    }
  }

  const saved = await supabase
    .from("tasks")
    .update({
      title,
      details,
      billing,
      price: billing === "fixed" ? price : null,
      hourly_rate: billing === "timesheet" ? hourlyRate : null,
      ...(billing === "timesheet" ? { paid_at: null, paid_by: null } : {}),
    })
    .eq("id", input.taskId)
    .select("id");
  if (saved.error) return "The task could not be saved.";
  if (!saved.data || saved.data.length === 0) return "That task was not found.";
  return null;
}

export async function chooseOpenTask(
  actorId: string,
  taskId: string,
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  const role = access?.role;
  if (role !== "employee" && role !== "both") return "You cannot choose a task.";
  if (!isUuid(taskId)) return "That task is not open.";

  const supabase = createServiceClient();
  if (!supabase) return "Tasks are unavailable right now.";

  const task = await supabase
    .from("tasks")
    .select("id, billing, status, price, paid_at")
    .eq("id", taskId)
    .maybeSingle();
  if (task.error || !task.data) return "That task could not be chosen.";
  const billing = task.data.billing;
  const status = task.data.status;
  const paid = task.data.paid_at != null;
  if (billing !== "fixed" && billing !== "timesheet") return "That task could not be chosen.";
  if (billing === "fixed" && status === "done" && paid) return "That task cannot be chosen.";
  if (billing === "fixed" && task.data.price == null) return "That task is no longer open.";

  const saved = await supabase.from("task_assignees").upsert(
    { task_id: taskId, employee_id: actorId },
    { onConflict: "task_id,employee_id", ignoreDuplicates: true },
  );
  if (saved.error) return "That task could not be chosen.";
  return null;
}

export async function setMissingPrice(
  actorId: string,
  taskId: string,
  priceText: string,
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  if (!access?.isAdmin) return "You cannot set a price.";
  if (!isUuid(taskId)) return "That task was not found.";

  const price = parsePrice(priceText);
  if (price === null) return "Enter a price in dollars, such as 150 or 150.00.";

  const supabase = createServiceClient();
  if (!supabase) return "Tasks are unavailable right now.";

  const { data, error } = await supabase
    .from("tasks")
    .update({ price })
    .eq("id", taskId)
    .eq("billing", "fixed")
    .is("price", null)
    .select("id");
  if (error) return "The price could not be saved.";
  if (!data || data.length === 0) return "That task already has a price.";
  return null;
}

export async function setMissingRate(
  actorId: string,
  taskId: string,
  rateText: string,
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  if (!access?.isAdmin) return "You cannot set an hourly rate.";
  if (!isUuid(taskId)) return "That task was not found.";

  const hourlyRate = parsePrice(rateText);
  if (hourlyRate === null) return "Enter an hourly rate in dollars, such as 25 or 25.00.";

  const supabase = createServiceClient();
  if (!supabase) return "Tasks are unavailable right now.";

  const { data, error } = await supabase
    .from("tasks")
    .update({ hourly_rate: hourlyRate })
    .eq("id", taskId)
    .eq("billing", "timesheet")
    .is("hourly_rate", null)
    .select("id");
  if (error) return "The hourly rate could not be saved.";
  if (!data || data.length === 0) return "That task already has an hourly rate.";
  return null;
}

export async function addTaskHours(
  actorId: string,
  taskId: string,
  hoursText: string,
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  const role = access?.role;
  if (role !== "employee" && role !== "both") return "You cannot add hours.";
  if (!isUuid(taskId)) return "That task was not found.";

  const hours = parseHours(hoursText);
  if (hours === null) return "Enter hours greater than 0, such as 1.5.";

  const supabase = createServiceClient();
  if (!supabase) return "Tasks are unavailable right now.";

  const task = await supabase
    .from("tasks")
    .select("id")
    .eq("id", taskId)
    .eq("billing", "timesheet")
    .maybeSingle();
  if (task.error) return "Hours could not be saved.";
  if (!task.data) return "Hours can be added on your timesheet task.";
  const member = await isTaskAssignee(supabase, taskId, actorId);
  if (member === null) return "Hours could not be saved.";
  if (!member) return "Hours can be added on your timesheet task.";

  const saved = await supabase.from("task_hours").insert({
    task_id: taskId,
    employee_id: actorId,
    hours,
  });
  if (saved.error) return "Hours could not be saved.";
  return null;
}

export async function clearTaskTimesheet(
  actorId: string,
  taskId: string,
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  if (!access?.isAdmin) return "You cannot clear a timesheet.";
  if (!isUuid(taskId)) return "That task was not found.";

  const supabase = createServiceClient();
  if (!supabase) return "Tasks are unavailable right now.";

  const task = await supabase
    .from("tasks")
    .select("id")
    .eq("id", taskId)
    .eq("billing", "timesheet")
    .maybeSingle();
  if (task.error) return "The timesheet could not be cleared.";
  if (!task.data) return "That task has no timesheet.";

  const cleared = await supabase.rpc("clear_task_timesheet", {
    target_task: taskId,
    admin_id: actorId,
  });
  if (cleared.error) return "The timesheet could not be cleared.";
  return null;
}

export async function markTaskPaid(actorId: string, taskId: string): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  if (!access?.isAdmin) return "You cannot mark a task paid.";
  if (!isUuid(taskId)) return "That task was not found.";

  const supabase = createServiceClient();
  if (!supabase) return "Tasks are unavailable right now.";

  const hasAssignee = await taskHasAssignee(supabase, taskId);
  if (hasAssignee === null) return "That task could not be marked paid.";
  if (!hasAssignee) return "That task cannot be marked paid.";

  const { data, error } = await supabase
    .from("tasks")
    .update({ paid_at: new Date().toISOString(), paid_by: actorId })
    .eq("id", taskId)
    .eq("billing", "fixed")
    .not("price", "is", null)
    .is("paid_at", null)
    .select("id");
  if (error) return "That task could not be marked paid.";
  if (!data || data.length === 0) return "That task cannot be marked paid.";
  return null;
}

export async function completeOwnTask(actorId: string, taskId: string): Promise<void> {
  if (!isUuid(taskId)) return;
  const supabase = createServiceClient();
  if (!supabase) return;

  const member = await isTaskAssignee(supabase, taskId, actorId);
  if (!member) return;

  await supabase.from("tasks").update({ status: "done" }).eq("id", taskId).eq("status", "open");
}

type HourRow = { id: string; employeeId: string; amount: number; createdAt: string };

type DraftTask = {
  id: string;
  title: string;
  details: string;
  assigneeEmail: string | null;
  legacyAssigneeId: string | null;
  status: "open" | "done";
  createdAt: string;
  createdLabel: string;
  billing: TaskBilling;
  priceAmount: number | null;
  priceLabel: string | null;
  rateAmount: number | null;
  rateLabel: string | null;
  paid: boolean;
  assigned: boolean;
  mine: boolean;
  available: boolean;
};

function toTask(
  row: unknown,
  actorId: string,
  emails: Map<string, string> | null,
): DraftTask | null {
  if (!row || typeof row !== "object") return null;
  const record = row as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id : "";
  const title = typeof record.title === "string" ? record.title.trim() : "";
  const details = typeof record.details === "string" ? record.details.trim() : "";
  const assigneeId =
    typeof record.assignee_id === "string" && record.assignee_id ? record.assignee_id : null;
  const createdAt = typeof record.created_at === "string" ? record.created_at : "";
  const status = record.status === "done" ? "done" : record.status === "open" ? "open" : null;
  const priceAmount = readPrice(record.price);
  const rateAmount = readPrice(record.hourly_rate);
  const billing: TaskBilling = record.billing === "timesheet" ? "timesheet" : "fixed";
  if (!id || !title || !createdAt || !status) return null;
  if (record.billing !== "fixed" && record.billing !== "timesheet") return null;
  const available = status === "open" && !assigneeId;
  return {
    id,
    title,
    details,
    assigneeEmail: assigneeId && emails ? (emails.get(assigneeId) ?? "Employee") : null,
    legacyAssigneeId: assigneeId,
    status,
    createdAt,
    createdLabel: formatWhen(createdAt),
    billing,
    priceAmount,
    priceLabel: priceAmount === null ? null : formatPrice(priceAmount),
    rateAmount,
    rateLabel: rateAmount === null ? null : `${formatPrice(rateAmount)}/hr`,
    paid: typeof record.paid_at === "string" && record.paid_at.length > 0,
    assigned: assigneeId !== null,
    mine: assigneeId === actorId,
    available,
  };
}

async function loadHours(
  supabase: NonNullable<ReturnType<typeof createServiceClient>>,
  taskIds: string[],
  employeeId: string | null,
): Promise<Map<string, HourRow[]> | null> {
  const grouped = new Map<string, HourRow[]>();
  if (taskIds.length === 0) return grouped;

  let query = supabase
    .from("task_hours")
    .select("id, task_id, employee_id, hours, created_at")
    .in("task_id", taskIds)
    .order("created_at", { ascending: false });
  if (employeeId) query = query.eq("employee_id", employeeId);

  const { data, error } = await query;
  if (error || !data) return null;

  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : "";
    const taskId = typeof record.task_id === "string" ? record.task_id : "";
    const rowEmployeeId = typeof record.employee_id === "string" ? record.employee_id : "";
    const createdAt = typeof record.created_at === "string" ? record.created_at : "";
    const amount = readPrice(record.hours);
    if (!id || !taskId || !rowEmployeeId || !createdAt || amount === null || amount <= 0) continue;
    const list = grouped.get(taskId) ?? [];
    list.push({ id, employeeId: rowEmployeeId, amount, createdAt });
    grouped.set(taskId, list);
  }
  return grouped;
}

async function loadAssignees(
  supabase: NonNullable<ReturnType<typeof createServiceClient>>,
  taskIds: string[],
): Promise<Map<string, string[]> | null> {
  const grouped = new Map<string, string[]>();
  if (taskIds.length === 0) return grouped;

  const { data, error } = await supabase
    .from("task_assignees")
    .select("task_id, employee_id")
    .in("task_id", taskIds);
  if (error || !data) return null;

  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const taskId = typeof record.task_id === "string" ? record.task_id : "";
    const employeeId = typeof record.employee_id === "string" ? record.employee_id : "";
    if (!taskId || !employeeId) continue;
    const list = grouped.get(taskId) ?? [];
    list.push(employeeId);
    grouped.set(taskId, list);
  }
  return grouped;
}

function applyMembership(
  task: DraftTask,
  memberIds: string[],
  actorId: string,
  emails: Map<string, string> | null,
) {
  const ids = new Set(memberIds);
  if (task.legacyAssigneeId) ids.add(task.legacyAssigneeId);
  const list = [...ids];
  task.mine = list.includes(actorId);
  task.assigned = list.length > 0;
  task.available = task.status === "open" && list.length === 0;
  if (!emails) return;
  task.assigneeEmail = list.length > 0 ? list.map((id) => emails.get(id) ?? "Employee").join(", ") : null;
}

async function isTaskAssignee(
  supabase: NonNullable<ReturnType<typeof createServiceClient>>,
  taskId: string,
  actorId: string,
): Promise<boolean | null> {
  const member = await supabase
    .from("task_assignees")
    .select("employee_id")
    .eq("task_id", taskId)
    .eq("employee_id", actorId)
    .maybeSingle();
  if (member.error) return null;
  if (member.data) return true;

  const task = await supabase.from("tasks").select("assignee_id").eq("id", taskId).maybeSingle();
  if (task.error) return null;
  return task.data?.assignee_id === actorId;
}

async function taskHasAssignee(
  supabase: NonNullable<ReturnType<typeof createServiceClient>>,
  taskId: string,
): Promise<boolean | null> {
  const members = await supabase
    .from("task_assignees")
    .select("employee_id", { count: "exact", head: true })
    .eq("task_id", taskId);
  if (members.error) return null;
  if ((members.count ?? 0) > 0) return true;

  const task = await supabase.from("tasks").select("assignee_id").eq("id", taskId).maybeSingle();
  if (task.error) return null;
  return typeof task.data?.assignee_id === "string" && task.data.assignee_id.length > 0;
}

function byChoiceOrder(a: DraftTask, b: DraftTask): number {
  const rank = (task: DraftTask) => (task.available ? 0 : task.status === "open" ? 1 : 2);
  const order = rank(a) - rank(b);
  if (order !== 0) return order;
  if (a.available && b.available) {
    const left = payAmount(a) ?? -1;
    const right = payAmount(b) ?? -1;
    if (left !== right) return right - left;
  }
  if (a.createdAt === b.createdAt) return 0;
  return a.createdAt < b.createdAt ? 1 : -1;
}

function parseBilling(value: string): TaskBilling | null {
  if (value === "fixed" || value === "timesheet") return value;
  return null;
}

function parseHours(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100) return null;
  return amount;
}

function optionalMoney(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return parsePrice(trimmed);
}

function parsePrice(value: string): number | null {
  const trimmed = value.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount < 0 || amount > 9_999_999_999.99) return null;
  return amount;
}

function readPrice(value: unknown): number | null {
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

function payAmount(task: DraftTask): number | null {
  return task.billing === "timesheet" ? task.rateAmount : task.priceAmount;
}

function formatHours(amount: number): string {
  const text = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(amount);
  return `${text} ${amount === 1 ? "hour" : "hours"}`;
}

function formatPrice(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return `${formatted} CT`;
}
