import type { StatusTone } from "../../components/ui/StatusPill";

// Persetujuan shows request statuses in Indonesian with a colour. Display only:
// the raw status values stay unchanged in data, API calls and business rules.
const APPROVAL_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  submitted: { label: "Menunggu", tone: "warning" },
  in_review: { label: "Diproses", tone: "info" },
  approved: { label: "Disetujui", tone: "success" },
  rejected: { label: "Ditolak", tone: "danger" },
  cancelled: { label: "Dibatalkan", tone: "neutral" },
};

export function approvalStatus(status: string): { label: string; tone: StatusTone } {
  return APPROVAL_STATUS[status] ?? { label: status, tone: "neutral" };
}
