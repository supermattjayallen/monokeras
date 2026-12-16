import { parseRole, readStaffAccess } from "@/lib/staff/profile";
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
  mine: boolean;
};

export type Workspace =
  | { kind: "unavailable" }
  | { kind: "denied" }
  | {
      kind: "ready";
      isAdmin: boolean;
      tasks: TaskItem[];
      assignees: { id: string; email: string }[];
      people: DirectoryPerson[];
      directoryError: boolean;
    };

export async function loadWorkspace(actorId: string): Promise<Workspace> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return { kind: "unavailable" };

  const role = access?.role ?? "hiring";
  const isAdmin = access?.isAdmin === true;
  const employee = role === "employee" || role === "both";
  if (!isAdmin && !employee) return { kind: "denied" };

  const supabase = createServiceClient();
  if (!supabase) return { kind: "unavailable" };

  let query = supabase
    .from("tasks")
    .select("id, title, details, assignee_id, status, created_at")
    .order("created_at", { ascending: false });
  if (!isAdmin) query = query.eq("assignee_id", actorId);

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
    .sort(byStatusThenNewest)
    .map((task) => ({
      id: task.id,
      title: task.title,
      details: task.details,
      assigneeEmail: task.assigneeEmail,
      status: task.status,
      createdLabel: task.createdLabel,
      mine: task.mine,
    }));

  const assignees = people
    .filter((person) => person.role === "employee" || person.role === "both")
    .map((person) => ({ id: person.id, email: person.email }));

  return { kind: "ready", isAdmin, tasks, assignees, people, directoryError };
}

export async function createAssignedTask(
  actorId: string,
  input: { title: string; details: string; assigneeId: string },
): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  if (!access?.isAdmin) return "You cannot assign tasks.";

  const title = input.title.trim();
  const details = input.details.trim();
  if (!title || title.length > 200) return "Enter a title of 200 characters or fewer.";
  if (details.length > 8000) return "Details are too long.";
  if (!isUuid(input.assigneeId)) return "Choose an employee.";

  const supabase = createServiceClient();
  if (!supabase) return "Tasks are unavailable right now.";

  const { data: profile, error: profileError } = await supabase
    .from("staff_profiles")
    .select("role")
    .eq("user_id", input.assigneeId)
    .maybeSingle();
  if (profileError) return "Tasks are unavailable right now.";

  const role = profile ? parseRole(profile.role) : null;
  if (role !== "employee" && role !== "both") return "Choose an employee.";

  const { error } = await supabase.from("tasks").insert({
    title,
    details,
    assignee_id: input.assigneeId,
    created_by: actorId,
    status: "open",
  });
  if (error) return "The task could not be saved.";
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

type DraftTask = TaskItem & { createdAt: string };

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
  const assigneeId = typeof record.assignee_id === "string" ? record.assignee_id : "";
  const createdAt = typeof record.created_at === "string" ? record.created_at : "";
  const status = record.status === "done" ? "done" : record.status === "open" ? "open" : null;
  if (!id || !title || !assigneeId || !createdAt || !status) return null;
  return {
    id,
    title,
    details,
    assigneeEmail: emails ? (emails.get(assigneeId) ?? null) : null,
    status,
    createdAt,
    createdLabel: formatWhen(createdAt),
    mine: assigneeId === actorId,
  };
}

function byStatusThenNewest(a: DraftTask, b: DraftTask): number {
  if (a.status !== b.status) return a.status === "open" ? -1 : 1;
  if (a.createdAt === b.createdAt) return 0;
  return a.createdAt < b.createdAt ? 1 : -1;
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
