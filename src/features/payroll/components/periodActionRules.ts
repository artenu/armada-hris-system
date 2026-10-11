export function periodActions(status: string, step?: string) {
  return {
    cancelValidation: status === "calculated",
    revise: ["draft", "revision"].includes(status) && ["reviewing", "roster_checked", "policy_set"].includes(step || ""),
    deleteDraft: status === "draft",
    clone: status !== "cancelled",
  };
}
