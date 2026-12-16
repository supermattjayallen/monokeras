import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { getHiringUser } from "@/lib/hiring/guard";

export async function requireWorkSession(): Promise<User> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");
  return user;
}
