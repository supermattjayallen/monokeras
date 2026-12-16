import { readStaffAccess } from "@/lib/staff/profile";
import { createServiceClient } from "@/lib/supabase/service";
import { loadDirectory, type DirectoryPerson } from "@/lib/work/directory";
import { isUuid } from "@/lib/work/ids";

export type TaskItem = {
  id: string;
  title: string;
  details: string;
  assigneeEmail: string | null;
  status: "open" | "done";
  createdLabel: string;
  priceLabel: string | null;
  mine: boolean;
  available: boolean;
};

export type Workspace =
  | { kind: "unavailable" }
  | { kind: "denied" }
  | {
      kind: "ready";
      isAdmin: boolean;
      canChoose: boolean;
      tasks: TaskItem[];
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

  let query = supabase
    .from("tasks")
    .select("id, title, details, assignee_id, status, created_at, price")
    .order("created_at", { ascending: false });
  if (!isAdmin) {
    query = query.or(
      `assignee_id.eq.${actorId},and(status.eq.open,assignee_id.is.null)`,
    );
  }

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

  const tasks = data
    .map((row) => toTask(row, actorId, isAdmin ? emails : null))
    .filter((task): task is DraftTask => task !== null)
    .sort(byChoiceOrder)
    .map((task) => ({
      id: task.id,
      title: task.title,
      details: task.details,
      assigneeEmail: task.assigneeEmail,
      status: task.status,
      createdLabel: task.createdLabel,
      priceLabel: task.priceLabel,
      mine: task.mine,
      available: task.available,
    }));

  return { kind: "ready", isAdmin, canChoose, tasks, people, directoryError };
}

export async function createPricedTask(
  actorId: string,
  input: { title: string; details: string; price: string },
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  if (!access?.isAdmin) return "You cannot add tasks.";

  const title = input.title.trim();
  const details = input.details.trim();
  const price = parsePrice(input.price);
  if (!title || title.length > 200) return "Enter a title of 200 characters or fewer.";
  if (details.length > 8000) return "Details are too long.";
  if (price === null) return "Enter a price in dollars, such as 150 or 150.00.";

  const supabase = createServiceClient();
  if (!supabase) return "Tasks are unavailable right now.";

  const { error } = await supabase.from("tasks").insert({
    title,
    details,
    price,
    assignee_id: null,
    created_by: actorId,
    status: "open",
  });
  if (error) return "The task could not be saved.";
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

  const { data, error } = await supabase
    .from("tasks")
    .update({ assignee_id: actorId })
    .eq("id", taskId)
    .eq("status", "open")
    .is("assignee_id", null)
    .not("price", "is", null)
    .select("id");
  if (error) return "That task could not be chosen.";
  if (!data || data.length === 0) return "That task is no longer open.";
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
    .is("price", null)
    .select("id");
  if (error) return "The price could not be saved.";
  if (!data || data.length === 0) return "That task already has a price.";
  return null;
}

export async function completeOwnTask(actorId: string, taskId: string): Promise<void> {
  if (!isUuid(taskId)) return;
  const supabase = createServiceClient();
  if (!supabase) return;

  await supabase
    .from("tasks")
    .update({ status: "done" })
    .eq("id", taskId)
    .eq("assignee_id", actorId)
    .eq("status", "open");
}

type DraftTask = TaskItem & { createdAt: string; priceAmount: number | null };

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
  if (!id || !title || !createdAt || !status) return null;
  const available = status === "open" && !assigneeId;
  return {
    id,
    title,
    details,
    assigneeEmail: assigneeId && emails ? (emails.get(assigneeId) ?? null) : null,
    status,
    createdAt,
    createdLabel: formatWhen(createdAt),
    priceAmount,
    priceLabel: priceAmount === null ? null : formatPrice(priceAmount),
    mine: assigneeId === actorId,
    available,
  };
}

function byChoiceOrder(a: DraftTask, b: DraftTask): number {
  const rank = (task: DraftTask) => (task.available ? 0 : task.status === "open" ? 1 : 2);
  const order = rank(a) - rank(b);
  if (order !== 0) return order;
  if (a.available && b.available) {
    const left = a.priceAmount ?? -1;
    const right = b.priceAmount ?? -1;
    if (left !== right) return right - left;
  }
  if (a.createdAt === b.createdAt) return 0;
  return a.createdAt < b.createdAt ? 1 : -1;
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
