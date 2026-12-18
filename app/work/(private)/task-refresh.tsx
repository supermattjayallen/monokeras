"use client";

import { createClient } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function TaskRefresh({
  url,
  anonKey,
  accessToken,
}: {
  url: string;
  anonKey: string;
  accessToken: string;
}) {
  const router = useRouter();
  const [live, setLive] = useState(false);

  useEffect(() => {
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };

    void supabase.realtime.setAuth(accessToken).then(() => {
      if (cancelled) return;
      channel = supabase
        .channel("work-tasks")
        .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, () => {
          router.refresh();
        })
        .subscribe((status) => {
          if (!cancelled) setLive(status === "SUBSCRIBED");
        });
    });

    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [router, url, anonKey, accessToken]);

  return <span hidden data-task-live={live ? "yes" : "no"} />;
}
