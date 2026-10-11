import { useEffect, useRef } from "react";

// Refresh read models on return to the tab and as a quiet fallback while open.
// A single in-flight request prevents focus/visibility/interval events from
// starting duplicate fetches or repeating a mutation.
export function useFocusPolling(refresh: () => Promise<unknown>, intervalMs = 300_000) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    let active = true;
    let pending = false;
    const run = () => {
      if (!active || pending || document.visibilityState === "hidden") return;
      pending = true;
      void Promise.resolve().then(() => latest.current()).catch(() => {}).finally(() => { pending = false; });
    };
    const onVisibility = () => { if (document.visibilityState === "visible") run(); };
    window.addEventListener("focus", run);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(run, intervalMs);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", run);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs]);
}
