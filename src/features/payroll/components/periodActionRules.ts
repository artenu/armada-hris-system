export function periodActions(status: string, step?: string) {
  return {
    cancelValidation: status === "calculated",
    revise: ["draft", "revision"].includes(status) && ["reviewing", "roster_checked", "policy_set"].includes(step || ""),
    deleteDraft: status === "draft",
    clone: status !== "cancelled",
  };
}

const RUN_STATUS_LABEL: Record<string, string> = { draft: "Draft", calculated: "Sudah dihitung", approved: "Disetujui", revision: "Revisi", paid: "Dibayar", cancelled: "Dibatalkan" };
const RUN_STEP_LABEL: Record<string, string> = { copied: "Disalin", policy_set: "Potongan ditetapkan", roster_checked: "Roster diperiksa", calculated: "Dihitung", reviewing: "Peninjauan", validated: "Tervalidasi" };
export const payrollStatusLabel = (status?: string | null) => status ? RUN_STATUS_LABEL[status] ?? status : "—";
export const payrollStepLabel = (step?: string | null) => step ? RUN_STEP_LABEL[step] ?? step : "—";
