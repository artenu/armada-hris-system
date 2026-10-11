import { standaloneAuthClient, type StandaloneAuthClient, type OperationRequest, type Decision } from "./client.ts";
export type RequestType = { code: string; name: string; description: string | null; icon_code: string; sla_hours: number };
export const getRequestTypes = (client: StandaloneAuthClient = standaloneAuthClient) => client.requestOperation<{ items: RequestType[] }>("/api/me/requests/types");
export const getRequests = (inbox = false, client: StandaloneAuthClient = standaloneAuthClient) => client.requestOperation<{ items: OperationRequest[] }>(inbox ? "/api/requests" : "/api/me/requests");
export const submitRequest = (body: { type_code: string; title: string; details: string }, client: StandaloneAuthClient = standaloneAuthClient) => client.requestOperation("/api/me/requests", "POST", body);
export const requestDetail = (id: string, inbox = false, client: StandaloneAuthClient = standaloneAuthClient) => client.requestOperation<{ request: OperationRequest }>(`${inbox ? "/api" : "/api/me"}/requests/${encodeURIComponent(id)}`);
export const decideRequest = (id: string, action: "approve" | "reject", body: Decision, client: StandaloneAuthClient = standaloneAuthClient) => client.requestOperation(`/api/requests/${encodeURIComponent(id)}/${action}`, "POST", body);
