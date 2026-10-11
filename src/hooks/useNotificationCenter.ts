import { useEffect, useState } from "react";
import { essApi, type ArmadaNotification } from "../lib/api/ess.ts";
import { getRequests } from "../lib/api/requests.ts";
import { getLeaveRequests, getLeaveSummary } from "../lib/api/leave.ts";
import { tasksApi } from "../lib/api/tasks.ts";
import { standaloneAuthClient } from "../lib/api/apiClient.ts";

// V17.37 header bell. Admin portal: pending requests + submitted profiles +
// unread notifications, opening the approval queue. Employee portal: new
// tasks + actionable leave approvals + unread request notices, opening the
// first relevant screen. Refreshed on focus and every 3 minutes (V17.32).
// badges: V17 nav badges per screen (Penugasan, Layanan Saya; admin Persetujuan).
export type NotificationCenter = { count: number; target: string; notifications: ArmadaNotification[]; badges: Record<string, number>; open: () => void };
const ess = essApi();

export function useNotificationCenter({ enabled, admin, hcga, myEmployeeId, onNavigate }: {
  enabled: boolean; admin: boolean; hcga: boolean; myEmployeeId: string | null; onNavigate: (screen: string) => void;
}): NotificationCenter {
  const [state, setState] = useState({ notifications: [] as ArmadaNotification[], pending: 0, profiles: 0, tasks: 0, leave: 0 });
  async function refresh() {
    const [notices, pending, profiles, tasks, leave] = await Promise.allSettled([
      ess.notifications(),
      admin && hcga && myEmployeeId ? getRequests(true) : Promise.resolve(null),
      hcga ? standaloneAuthClient.requestOperation<{ items: Array<{ status?: string }> }>("/api/profile-reviews") : Promise.resolve(null),
      !admin && myEmployeeId ? tasksApi().workspace() : Promise.resolve(null),
      !admin && myEmployeeId ? getLeaveSummary(new Date().getFullYear()).then(summary => summary.can_approve ? getLeaveRequests(true) : null) : Promise.resolve(null),
    ]);
    setState({
      notifications: notices.status === "fulfilled" ? notices.value.data ?? [] : [],
      pending: pending.status === "fulfilled" ? pending.value?.items.filter(item => ["submitted", "in_review"].includes(item.status)).length ?? 0 : 0,
      profiles: profiles.status === "fulfilled" ? profiles.value?.items.filter(item => item.status === "submitted").length ?? 0 : 0,
      tasks: tasks.status === "fulfilled" ? (tasks.value?.data?.tasks ?? []).filter(task => task.assignee_id === myEmployeeId && task.status === "assigned").length : 0,
      leave: leave.status === "fulfilled" ? leave.value?.items.filter(item => item.can_decide).length ?? 0 : 0,
    });
  }
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(onFocus, 180000);
    return () => { window.removeEventListener("focus", onFocus); window.clearInterval(timer); };
  }, [enabled, admin, hcga, myEmployeeId]);
  const requestNotices = state.notifications.filter(n => n.target_tab === "Layanan Saya" || n.category === "request").length;
  const count = admin ? state.pending + state.profiles + state.notifications.length : state.tasks + state.leave + requestNotices;
  const target = admin || state.leave > 0 ? "approvals" : state.tasks > 0 ? "tasks" : "requests";
  const badges: Record<string, number> = admin ? { approvals: state.pending + state.profiles } : { tasks: state.tasks, requests: requestNotices };
  return { count, target, notifications: state.notifications, badges, open: () => { onNavigate(target); void ess.markNotificationsRead().then(() => refresh()); } };
}
