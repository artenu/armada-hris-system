import { standaloneAuthClient, type StandaloneAuthClient } from "../../../lib/api/client.ts";
import { toResult, enc, type ApiResult } from "../../../lib/api/result.ts";

export type RegionLevel = "provinces" | "cities" | "districts" | "villages";
export type RegionLoader = (level: RegionLevel, parent?: string) => Promise<ApiResult<{ items: unknown[] }>>;
type Body = Record<string, unknown>;

// Purpose-built Recruitment routes; HCGA administers, the director reads.
export function recruitmentApi(client: StandaloneAuthClient = standaloneAuthClient) {
  const get = <T = unknown>(path: string) => toResult(client.requestOperation<T>(path));
  const send = <T = unknown>(method: "POST" | "PUT" | "DELETE", path: string, body?: Body) => toResult(client.requestOperation<T>(path, method, body));
  const base = "/api/recruitment";
  return {
    workspace: () => get(`${base}/workspace`),
    employeeOptions: () => get<{ items: unknown[] }>(`${base}/employee-options`),
    reference: (kind: "departments" | "positions" | "work-locations" | "employment-types") => get<{ items: unknown[] }>(`${base}/reference/${kind}`),
    regions: ((level, parent) => get<{ items: unknown[] }>(`${base}/regions/${level}${parent ? `?parent=${enc(parent)}` : ""}`)) as RegionLoader,
    saveRequisition: (id: string | null, body: Body) => id ? send("PUT", `${base}/requisitions/${enc(id)}`, body) : send("POST", `${base}/requisitions`, body),
    verifyRequisition: (id: string) => send("POST", `${base}/requisitions/${enc(id)}/verify`),
    closeRequisition: (id: string, note: string | null) => send("POST", `${base}/requisitions/${enc(id)}/close`, { note }),
    careerPosting: (id: string) => get<{ posting: CareerPosting | null }>(`${base}/requisitions/${enc(id)}/career-posting`),
    saveCareerPosting: (id: string, body: CareerPosting) => send("PUT", `${base}/requisitions/${enc(id)}/career-posting`, body),
    saveCandidate: (id: string | null, body: Body) => id ? send("PUT", `${base}/candidates/${enc(id)}`, body) : send("POST", `${base}/candidates`, body),
    deleteCandidate: (id: string) => send("DELETE", `${base}/candidates/${enc(id)}`),
    addStatus: (candidateId: string, body: Body) => send("POST", `${base}/candidates/${enc(candidateId)}/statuses`, body),
    saveProfile: (candidateId: string, body: Body) => send("PUT", `${base}/candidates/${enc(candidateId)}/profile`, body),
    selfFillLink: (candidateId: string) => send("POST", `${base}/candidates/${enc(candidateId)}/self-fill-link`),
    testSessionLink: (candidateId: string) => send("POST", `${base}/candidates/${enc(candidateId)}/test-session-link`),
    addOfflineTest: (candidateId: string, body: Body) => send("POST", `${base}/candidates/${enc(candidateId)}/offline-tests`, body),
    deleteTestAssignment: (id: string) => send("DELETE", `${base}/test-assignments/${enc(id)}`),
    testConclusion: (candidateId: string, body: Body) => send("PUT", `${base}/candidates/${enc(candidateId)}/test-conclusion`, body),
    documentStatus: (checklistId: string, body: Body) => send("PUT", `${base}/document-checklist/${enc(checklistId)}`, body),
    startInterview: (candidateId: string, body: Body) => send("POST", `${base}/candidates/${enc(candidateId)}/interviews`, body),
    updateInterview: (id: string, body: Body) => send("PUT", `${base}/interviews/${enc(id)}`, body),
    saveScore: (scoreId: string, body: Body) => send("PUT", `${base}/interview-scores/${enc(scoreId)}`, body),
    finalizeInterview: (id: string, body: Body) => send("POST", `${base}/interviews/${enc(id)}/finalize`, body),
    interviewSchedule: () => get<InterviewScheduleRow[]>(`${base}/interview-schedule`),
    setInterviewSchedule: (candidateId: string, body: Body) => send("PUT", `${base}/candidates/${enc(candidateId)}/interview-schedule`, body),
    setInterviewOutcome: (candidateId: string, outcome: "selesai" | "tidak_hadir") => send("PUT", `${base}/candidates/${enc(candidateId)}/interview-outcome`, { outcome }),
    saveInterviewHrNotes: (interviewId: string, hr_notes: string | null) => send("PUT", `${base}/interviews/${enc(interviewId)}/hr-notes`, { hr_notes }),
    interviewLetter: (candidateId: string, body: Body) => send("POST", `${base}/candidates/${enc(candidateId)}/interview-letters`, body),
    offeringLetter: (candidateId: string, body: Body) => send("POST", `${base}/candidates/${enc(candidateId)}/offering-letters`, body),
    respondOffer: (letterId: string, response: "menerima" | "menolak") => send("POST", `${base}/offering-letters/${enc(letterId)}/response`, { response }),
    recruit: (candidateId: string, body: Body) => send("POST", `${base}/candidates/${enc(candidateId)}/recruit`, body),
  };
}

// Public text of a requisition on the company websites.
export type CareerPosting = {
  title: string; company_name: string; location: string; description: string; requirements: string[];
  apply_email: string; closes_on: string | null; sites: string[]; is_published: boolean;
};

export type InterviewScheduleRow = {
  candidate_id: string; candidate_name: string; position_label: string;
  interview_date: string; interview_time: string | null; mode: "online" | "offline" | null;
};

// Anonymous candidate links: token-scoped, no session cookies or bearer token.
export function candidatePublicApi(token: string, client: StandaloneAuthClient = standaloneAuthClient) {
  const base = `/api/public/candidate`;
  const t = enc(token);
  return {
    selfFillForm: () => toResult(client.requestPublic(`${base}/self-fill/${t}`)),
    submitSelfFill: (body: Body) => toResult(client.requestPublic(`${base}/self-fill/${t}`, "POST", body)),
    regions: ((level, parent) => toResult(client.requestPublic<{ items: unknown[] }>(`${base}/self-fill/${t}/regions/${level}${parent ? `?parent=${enc(parent)}` : ""}`))) as RegionLoader,
    testSession: () => toResult(client.requestPublic(`${base}/tests/${t}`)),
    testModule: (moduleKey: string) => toResult(client.requestPublic(`${base}/tests/${t}/modules/${enc(moduleKey)}`)),
    submitTestModule: (moduleKey: string, answers: Record<string, number | string>) =>
      toResult(client.requestPublic(`${base}/tests/${t}/modules/${enc(moduleKey)}`, "POST", { answers })),
  };
}

export const recruitment = recruitmentApi();
