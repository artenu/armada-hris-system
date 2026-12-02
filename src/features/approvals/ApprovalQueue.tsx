"use client";
import { useState } from "react";
import { getRequests, decideRequest, requestDetail } from "../../lib/api/requests.ts";
import { getLeaveSummary, getLeaveRequests, decideLeave, leaveDetail } from "../../lib/api/leave.ts";
import { getCorrections, decideCorrection, correctionDetail } from "../../lib/api/attendance.ts";
import type { AuthApiError, OperationRequest } from "../../lib/api/client.ts";
import { standaloneAuthClient } from "../../lib/api/apiClient.ts";
import { jakartaDate } from "../../lib/operations.ts";
import { useWorkflow } from "../../hooks/useWorkflow.ts";
import { ProfileReviewWorkspace } from "../profile/ProfileWorkflow";
import { EmptyState, PageHeader, StatusPill } from "../../components/ui";
import { ApprovalRequestDetail, ApprovalRequestList } from "./ApprovalRequestList";
import "./approvals.css";

// V17.37 "Persetujuan" (LegacyHome.tsx:8187-8333): one approval queue with the
// workflow summary, the leave decisions of direct reports, the service inbox
// and (HCGA) profile verification. Decisions reuse the existing standalone
// inbox APIs; the employee's own submission forms stay in Layanan Saya and
// Cuti / Izin.
export function ApprovalQueue({ employeeLinked, reviewer, hcga, onAuthError }: { employeeLinked: boolean; reviewer: boolean; hcga: boolean; onAuthError: (error: AuthApiError) => void }) {
  const [selected, setSelected] = useState<OperationRequest | null>(null);
  const state = useWorkflow(async () => {
    // Leave decisions belong to an approver with an employee record (direct reports).
    const summary = employeeLinked ? await getLeaveSummary(Number(jakartaDate().slice(0, 4))) : { can_approve: false };
    const [requests, corrections, leave, profiles] = await Promise.all([
      // The HCGA service inbox is scoped to an approver with an employee record.
      reviewer && employeeLinked ? getRequests(true) : Promise.resolve({ items: [] as OperationRequest[] }),
      // V17 showed every request type (request_directory) here, attendance corrections
      // included. The standalone API serves corrections on their own HCGA-only endpoint,
      // so without this HCGA had no screen on which to decide them.
      hcga && reviewer && employeeLinked ? getCorrections(true) : Promise.resolve({ items: [] as OperationRequest[] }),
      summary.can_approve ? getLeaveRequests(true) : Promise.resolve({ items: [] as OperationRequest[] }),
      hcga ? standaloneAuthClient.requestOperation<{ items: Array<{ status?: string }> }>("/api/profile-reviews") : Promise.resolve({ items: [] }),
    ]);
    const merged = [...requests.items, ...corrections.items].sort((a, b) => String(b.submitted_at).localeCompare(String(a.submitted_at)));
    return { requests: merged, leave: leave.items, submittedProfiles: profiles.items.filter(item => item.status === "submitted").length };
  }, onAuthError);
  const isCorrection = (id: string) => (state.data?.requests ?? []).some(request => request.id === id && request.type_code === "ATT_CORR");
  const showLeave = (id: string) => void state.run(async () => { setSelected((await leaveDetail(id, true)).request); });
  const showRequest = (id: string) => void state.run(async () => {
    setSelected((isCorrection(id) ? await correctionDetail(id, true) : await requestDetail(id, true)).request); });
  const requests = state.data?.requests ?? [], leave = state.data?.leave ?? [];
  const actionableLeave = leave.filter(request => request.can_decide);
  // Every decision waiting on this user: inbox requests, subordinates' leave and profiles
  // (leave was left out, so one pending leave + one service request showed "1").
  const waiting = requests.filter(request => request.status === "submitted" || request.status === "in_review").length + actionableLeave.length
    + (state.data?.submittedProfiles ?? 0);
  // U5: one heading per section, readable cards and dialogs from the shared Modal.
  // What is shown, the counts and every decision call are unchanged.
  return <section className="workflow-page approval-queue persetujuan-page">
    <PageHeader eyebrow="WORKFLOW · TAHAP 1" title="Antrean Persetujuan" subtitle="Keputusan terpusat dengan status dan jejak proses yang jelas." />
    <div className="workflow-summary persetujuan-summary">
      {/* The inbox APIs return pending items only, so approved/rejected tiles were always 0;
          the tiles show what is waiting, split by where it is decided. */}
      <article><span>Menunggu keputusan</span><strong>{waiting}</strong></article>
      <article><span>Cuti & izin bawahan</span><strong>{actionableLeave.length}</strong></article>
      <article><span>Layanan & koreksi HCGA</span><strong>{requests.filter(request => request.status === "submitted" || request.status === "in_review").length}</strong></article>
    </div>
    {state.error && <div className="request-feedback" role="alert">{state.error}</div>}
    {actionableLeave.length > 0 && <section className="persetujuan-section" aria-labelledby="persetujuan-leave-heading">
      <header className="persetujuan-section-header"><div><p className="eyebrow">KEPUTUSAN ANDA</p><h2 id="persetujuan-leave-heading">Cuti & izin bawahan</h2></div>
        <StatusPill tone="warning">{actionableLeave.length} menunggu</StatusPill></header>
      <ApprovalRequestList label="Cuti & izin bawahan" items={actionableLeave} busy={state.busy} error={state.error} onDetail={showLeave}
        onDecide={(id, action, body) => state.run(() => decideLeave(id, action, body))} />
    </section>}
    {reviewer && <section className="persetujuan-section" aria-labelledby="persetujuan-inbox-heading">
      <header className="persetujuan-section-header"><div><h2 id="persetujuan-inbox-heading">Inbox Layanan HCGA</h2></div></header>
      <ApprovalRequestList label="Inbox Layanan HCGA" items={requests} busy={state.busy} error={state.error} onDetail={showRequest}
        onDecide={(id, action, body) => state.run(() => isCorrection(id) ? decideCorrection(id, action, body) : decideRequest(id, action, body))} />
    </section>}
    {selected && <ApprovalRequestDetail request={selected} busy={state.busy} onClose={() => setSelected(null)} />}
    {hcga && <ProfileReviewWorkspace embedded />}
    {!state.busy && !actionableLeave.length && !requests.length && !hcga && <EmptyState title="Tidak ada antrean persetujuan"
      description="Pengajuan yang memerlukan keputusan Anda akan muncul di sini." />}
  </section>;
}
