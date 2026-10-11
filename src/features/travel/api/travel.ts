import { standaloneAuthClient, type StandaloneAuthClient } from "../../../lib/api/client.ts";
import { toResult, enc } from "../../../lib/api/result.ts";
import type { FileLink } from "../../../lib/api/training.ts";

type Body = Record<string, unknown>;

// Business trips: employee submissions; director/HCGA decisions; HCGA payouts.
export function travelApi(client: StandaloneAuthClient = standaloneAuthClient) {
  const send = <T = unknown>(path: string, body?: Body) => toResult(client.requestOperation<T>(path, "POST", body));
  const trip = (id: string) => `/api/me/travel/trips/${enc(id)}`;
  return {
    mine: () => toResult(client.requestOperation("/api/me/travel")),
    workspace: () => toResult(client.requestOperation("/api/travel/workspace")),
    createTrip: (body: Body) => send("/api/me/travel/trips", body),
    decideTrip: (id: string, decision: "approved" | "rejected", body: Body) => send(`/api/travel/trips/${enc(id)}/${decision === "approved" ? "approve" : "reject"}`, body),
    requestCashAdvance: (tripId: string, body: Body) => send(`${trip(tripId)}/cash-advances`, body),
    decideCashAdvance: (id: string, decision: "disbursed" | "rejected") => send(`/api/travel/cash-advances/${enc(id)}/${decision === "disbursed" ? "disburse" : "reject"}`),
    submitReimbursement: (tripId: string, body: Body) => send(`${trip(tripId)}/reimbursements`, body),
    decideReimbursement: (id: string, decision: "paid" | "rejected") => send(`/api/travel/reimbursements/${enc(id)}/${decision === "paid" ? "pay" : "reject"}`),
    approveEntertain: (id: string) => send(`/api/travel/reimbursements/${enc(id)}/director-approve`),
    submitMeeting: (tripId: string, body: Body) => send(`${trip(tripId)}/meeting`, body),
    submitReport: (tripId: string, body: Body) => send(`${trip(tripId)}/report`, body),
    uploadReportPhoto: (tripId: string, file: File) => toResult(client.uploadOperation<{ path: string }>(`${trip(tripId)}/files`, file, file.name)),
    fileLink: (tripId: string, path: string) => send<FileLink>(`/api/travel/trips/${enc(tripId)}/files/link`, { path }),
  };
}

export const travel = travelApi();
