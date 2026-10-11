import { useEffect } from "react";
import { standaloneAuthClient } from "../lib/api/apiClient.ts";

// Replaces V17's Supabase Realtime presence channel: while the tab is visible
// the session reports activity every 60 s (the server stores app_users.
// last_seen_at, writing at most every 30 s). Hidden or closed tabs simply stop
// reporting and appear offline after the 2-minute threshold.
export const PRESENCE_HEARTBEAT_MS = 60_000;

export function usePresenceHeartbeat(enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof document === "undefined") return;
    const beat = () => { if (document.visibilityState === "visible") void standaloneAuthClient.requestOperation("/api/me/presence", "POST").catch(() => {}); };
    beat();
    const timer = window.setInterval(beat, PRESENCE_HEARTBEAT_MS);
    document.addEventListener("visibilitychange", beat);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", beat); };
  }, [enabled]);
}

// Online when seen within 2 minutes (the server computes the same flag).
export function presenceLabel(lastSeen: string | null | undefined, online: boolean | undefined, now = Date.now()) {
  if (online) return "Online";
  if (!lastSeen) return "Offline";
  const seen = new Date(lastSeen);
  const minutes = Math.floor((now - seen.getTime()) / 60000);
  if (minutes < 60) return `Terakhir aktif ${Math.max(1, minutes)} menit lalu`;
  const sameDay = new Date(now).toDateString() === seen.toDateString();
  return `Terakhir aktif ${sameDay ? seen.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : seen.toLocaleDateString("id-ID", { day: "numeric", month: "short" })}`;
}
