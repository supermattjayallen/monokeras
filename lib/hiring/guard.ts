import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { readStaffAccess } from "@/lib/staff/profile";
import { createAuthClient } from "@/lib/supabase/auth";

export async function getHiringUser(): Promise<User | null> {
  const supabase = await createAuthClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

export async function requireHiringUser(): Promise<User> {
  const user = await getHiringUser();
  if (!user) redirect("/hiring/sign-in");

  // Employee-only accounts stay out of applications. A missing profile stays
  // on the hiring path so existing hiring users keep working.
  const access = await readStaffAccess(user.id);
  if (access && access !== "unavailable" && access.role === "employee") {
    redirect("/work");
  }

  return user;
}
