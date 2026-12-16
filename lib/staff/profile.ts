import { createServiceClient } from "@/lib/supabase/service";

export type StaffRole = "hiring" | "employee" | "both";

export type StaffAccess = {
  role: StaffRole;
  isAdmin: boolean;
};

export function parseRole(value: unknown): StaffRole | null {
  if (value === "hiring" || value === "employee" || value === "both") return value;
  return null;
}

/**
 * Reads the server-only staff profile.
 * `null` means the user has no row yet and should be treated as hiring.
 * `"unavailable"` means the profile could not be read.
 */
export async function readStaffAccess(
  userId: string,
): Promise<StaffAccess | null | "unavailable"> {
  const supabase = createServiceClient();
  if (!supabase) return "unavailable";

  const { data, error } = await supabase
    .from("staff_profiles")
    .select("role, is_admin")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) return "unavailable";
  if (!data) return null;

  const role = parseRole(data.role);
  if (!role) return "unavailable";
  return { role, isAdmin: data.is_admin === true };
}
