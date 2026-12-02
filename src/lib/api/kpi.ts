import { standaloneAuthClient, type StandaloneAuthClient } from "./client.ts";
import { endpoint } from "./ops.ts";

// KPI review flow, operational cycle and governance. All calculations,
// sequencing and publication rules stay in the legacy SQL functions.
export function kpiApi(client: StandaloneAuthClient = standaloneAuthClient) {
  const get = (path: string) => endpoint(client, "GET", path);
  const post = (path: string) => endpoint(client, "POST", path);
  const put = (path: string) => endpoint(client, "PUT", path);
  const r = "/api/kpi/reviews/:p_review_id";
  const c = "/api/kpi/cycle-reviews/:p_review_id";
  return {
    getMyKpiWorkspace: get("/api/me/kpi/workspace"),
    getKpiAttendanceSnapshot: get("/api/kpi/attendance-snapshot"),
    submitKpiReviewV3: post("/api/kpi/reviews"),
    submitKpiForApproval: post(`${r}/submit`),
    approveAndPublishKpi: post(`${r}/approve`),
    directorApproveKpi: post(`${r}/director-approve`),
    acknowledgeMyKpiReview: post(`${r}/acknowledge`),
    returnKpiReviewToDraft: post(`${r}/return`),
    deleteKpiReview: post(`${r}/delete`),
    saveKpiTemplate: post("/api/kpi/templates"),
    getKpiOperationalWorkspace: get("/api/kpi/operational-workspace"),
    getKpiPeriodDetail: get("/api/kpi/periods/:p_period_id/detail"),
    createKpiPeriod: post("/api/kpi/periods"),
    openKpiOperationalPeriod: post("/api/kpi/periods/:p_period_id/open"),
    finalizeKpiPeriod: post("/api/kpi/periods/:p_period_id/finalize"),
    getKpiEvidenceEntries: get("/api/kpi/target-items/:p_target_item_id/evidence"),
    addKpiEvidenceEntry: post("/api/kpi/target-items/:p_target_item_id/evidence"),
    deleteKpiEvidenceEntry: endpoint(client, "DELETE", "/api/kpi/evidence/:p_id"),
    saveKpiTargetItems: put(`${c}/target-items`),
    saveKpiEmployeeRealization: put(`${c}/realization`),
    saveKpiManagerScores: put(`${c}/manager-scores`),
    pullKpiSystemValues: post(`${c}/pull-system`),
    finalizeKpiCycleReview: post(`${c}/finalize`),
    manageFinalKpiReview: post(`${c}/final-action`),
    getKpiGovernanceWorkspace: get("/api/kpi/governance"),
    assignKpiProfile: post("/api/kpi/profile-assignments"),
    setKpiEvaluator: post("/api/kpi/evaluators"),
    saveKpiJobProfile: put("/api/kpi/job-profiles/:p_profile_id"),
  };
}

export const kpi = kpiApi();
