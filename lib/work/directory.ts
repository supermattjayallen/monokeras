import type { User } from "@supabase/supabase-js";
import { site } from "@/content/site";
import { parseRole, readStaffAccess, type StaffRole } from "@/lib/staff/profile";
import { createServiceClient } from "@/lib/supabase/service";
import { isUuid } from "@/lib/work/ids";

type ServiceClient = NonNullable<ReturnType<typeof createServiceClient>>;

export type DirectoryPerson = {
  id: string;
  email: string;
  role: StaffRole;
  isAdmin: boolean;
};

const inviteRedirect = `${site.url}/work/sign-in`;

export async function inviteEmployee(
  actorId: string,
  email: string,
): Promise<string | null> {
  const denied = await adminError(actorId);
  if (denied) return denied;

  const parsed = parseEmail(email);
  if (!parsed) return "Enter a valid email.";

  const supabase = createServiceClient();
  if (!supabase) return "Invites are unavailable right now.";

  const invited = await supabase.auth.admin.inviteUserByEmail(parsed, {
    redirectTo: inviteRedirect,
  });

  if (!invited.error && invited.data.user) {
    const saved = await grantEmployee(supabase, invited.data.user.id, "new");
    return saved ? null : "The invite was sent, but the employee role could not be saved.";
  }

  const message = invited.error?.message.toLowerCase() ?? "";
  const code = invited.error?.code ?? "";
  const duplicate =
    code === "email_exists" ||
    message.includes("already") ||
    message.includes("registered");
  if (!duplicate) return "The invite could not be sent.";

  const existingId = await findAuthUserIdByEmail(supabase, parsed);
  if (!existingId) return "The invite could not be sent.";

  const saved = await grantEmployee(supabase, existingId, "existing");
  return saved ? null : "The role could not be saved.";
}

export async function setStaffRole(
  actorId: string,
  userId: string,
  role: string,
): Promise<string | null> {
  const denied = await adminError(actorId);
  if (denied) return denied;

  const next = parseRole(role);
  if (!next || !isUuid(userId)) return "That role could not be saved.";

  const supabase = createServiceClient();
  if (!supabase) return "Roles are unavailable right now.";

  const existing = await supabase.auth.admin.getUserById(userId);
  if (existing.error || !existing.data.user) return "That person was not found.";

  const { error } = await supabase.from("staff_profiles").upsert(
    { user_id: userId, role: next },
    { onConflict: "user_id" },
  );
  if (error) return "The role could not be saved.";
  return null;
}

export async function loadDirectory(
  supabase: ServiceClient,
): Promise<{ people: DirectoryPerson[] } | { error: true }> {
  const listed = await listAuthUsers(supabase);
  if (!listed) return { error: true };

  const { data, error } = await supabase
    .from("staff_profiles")
    .select("user_id, role, is_admin");
  if (error) return { error: true };

  const profiles = new Map<string, { role: StaffRole; isAdmin: boolean }>();
  for (const row of data ?? []) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const id = typeof record.user_id === "string" ? record.user_id : "";
    const role = parseRole(record.role);
    if (!id || !role) continue;
    profiles.set(id, { role, isAdmin: record.is_admin === true });
  }

  const people = listed
    .map((user) => {
      const profile = profiles.get(user.id);
      return {
        id: user.id,
        email: user.email,
        role: profile?.role ?? "hiring",
        isAdmin: profile?.isAdmin === true,
      };
    })
    .sort((a, b) => a.email.localeCompare(b.email));

  return { people };
}

async function adminError(actorId: string): Promise<string | null> {
  const access = await readStaffAccess(actorId);
  if (access === "unavailable") return "Tasks are unavailable right now.";
  if (!access?.isAdmin) return "You cannot assign tasks.";
  return null;
}

async function grantEmployee(
  supabase: ServiceClient,
  userId: string,
  mode: "new" | "existing",
): Promise<boolean> {
  const { data, error } = await supabase
    .from("staff_profiles")
    .select("role, is_admin")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return false;

  const current = data ? parseRole(data.role) : null;
  const isAdmin = data?.is_admin === true;
  const role: StaffRole =
    mode === "new"
      ? "employee"
      : current === "hiring" || current === "both"
        ? "both"
        : "employee";

  const saved = await supabase.from("staff_profiles").upsert(
    { user_id: userId, role, is_admin: isAdmin },
    { onConflict: "user_id" },
  );
  return !saved.error;
}

async function findAuthUserIdByEmail(
  supabase: ServiceClient,
  email: string,
): Promise<string | null> {
  const users = await listAuthUsers(supabase);
  if (!users) return null;
  const needle = email.toLowerCase();
  return users.find((user) => user.email.toLowerCase() === needle)?.id ?? null;
}

async function listAuthUsers(
  supabase: ServiceClient,
): Promise<{ id: string; email: string }[] | null> {
  const people: { id: string; email: string }[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) return null;
    for (const user of data.users) {
      const entry = authEmail(user);
      if (entry) people.push(entry);
    }
    if (data.users.length < 200) break;
  }
  return people;
}

function authEmail(user: User): { id: string; email: string } | null {
  const email = user.email?.trim();
  if (!email) return null;
  return { id: user.id, email };
}

function parseEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  if (email.length > 320) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}
