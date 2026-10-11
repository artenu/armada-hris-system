import { standaloneAuthClient, type StandaloneAuthClient } from "../../../lib/api/client.ts";
import { endpoint, upsert } from "../../../lib/api/ops.ts";

// Employee assessments (V2) and organizational assessment cycles.
export function assessmentApi(client: StandaloneAuthClient = standaloneAuthClient) {
  const get = (path: string) => endpoint(client, "GET", path);
  const post = (path: string) => endpoint(client, "POST", path);
  const put = (path: string) => endpoint(client, "PUT", path);
  const del = (path: string) => endpoint(client, "DELETE", path);
  const a = "/api/assessments/:p_assessment_id";
  const o = "/api/org-assessments";
  return {
    getAssessmentWorkspaceV2: get("/api/assessments/workspace"),
    getAssessmentEligibility: get("/api/assessments/eligibility"),
    createAssessmentV2: post("/api/assessments"),
    getAssessmentDetailV2: get(a),
    saveAssessmentScoresV2: put(`${a}/scores`),
    saveAssessmentInterviewV1568: put(`${a}/interview`),
    assessmentActionV2: post(`${a}/actions`),
    assessmentAdminMutationV2: post(`${a}/admin-actions`),
    getAssessmentWorkspace: get(`${o}/workspace`),
    createAssessmentCycle: post(`${o}/cycles`),
    openAssessmentCycle: post(`${o}/cycles/:p_cycle_id/open`),
    closeAssessmentCycle: post(`${o}/cycles/:p_cycle_id/close`),
    getAssessmentRecap: get(`${o}/cycles/:p_cycle_id/recap`),
    getAssessmentResponseDetail: get(`${o}/responses/:p_response_id`),
    saveAssessmentAnswers: put(`${o}/responses/:p_response_id/answers`),
    submitAssessmentResponse: post(`${o}/responses/:p_response_id/submit`),
    recordAssessmentInterview: put(`${o}/responses/:p_response_id/interview`),
    markAssessmentResponseReviewed: post(`${o}/responses/:p_response_id/reviewed`),
    reopenAssessmentResponse: post(`${o}/responses/:p_response_id/reopen`),
    saveAssessmentFinding: upsert(client, `${o}/findings`),
    deleteAssessmentFinding: del(`${o}/findings/:p_id`),
    saveAssessmentRecommendation: upsert(client, `${o}/recommendations`),
    deleteAssessmentRecommendation: del(`${o}/recommendations/:p_id`),
  };
}

export const assessment = assessmentApi();
