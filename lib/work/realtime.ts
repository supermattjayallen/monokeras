import { createAuthClient } from "@/lib/supabase/auth";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

export type WorkRealtimeAuth = {
  url: string;
  anonKey: string;
  accessToken: string;
};

export async function readWorkRealtimeAuth(): Promise<WorkRealtimeAuth | null> {
  const url = supabaseUrl();
  const anonKey = supabaseAnonKey();
  const supabase = await createAuthClient();
  if (!url || !anonKey || !supabase) return null;

  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) return null;
  return { url, anonKey, accessToken };
}
