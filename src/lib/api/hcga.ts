import { standaloneAuthClient, type StandaloneAuthClient } from "./client.ts";
import { toResult, enc } from "./result.ts";

type Body = Record<string, unknown>;
export type Capabilities = { hcga: boolean; director: boolean; employee_linked: boolean; fleet_view?: boolean; fleet_editor?: boolean };

// Work instructions (HCGA manage, director read) and handover notes (sender-owned).
export function hcgaApi(client: StandaloneAuthClient = standaloneAuthClient) {
  const get = <T = unknown>(path: string) => toResult(client.requestOperation<T>(path));
  const send = <T = unknown>(method: "POST" | "PUT" | "DELETE", path: string, body?: Body) => toResult(client.requestOperation<T>(path, method, body));
  return {
    capabilities: () => client.requestOperation<Capabilities>("/api/me/capabilities"),
    workWorkspace: () => get("/api/hcga/work-instructions"),
    employeeOptions: () => get<{ items: unknown[] }>("/api/hcga/employee-options"),
    saveWorkInstruction: (id: string | null, body: Body) => id
      ? send("PUT", `/api/hcga/work-instructions/${enc(id)}`, body) : send("POST", "/api/hcga/work-instructions", body),
    deleteWorkInstruction: (id: string) => send("DELETE", `/api/hcga/work-instructions/${enc(id)}`),
    addWorkStatus: (id: string, body: Body) => send("POST", `/api/hcga/work-instructions/${enc(id)}/statuses`, body),
    handoverWorkspace: () => get("/api/hcga/handover-notes"),
    myHandoverWorkspace: () => get("/api/me/handover-notes"),
    saveHandoverDraft: (id: string | null, body: Body) => id
      ? send<{ id: string }>("PUT", `/api/me/handover-notes/${enc(id)}`, body) : send<{ id: string }>("POST", "/api/me/handover-notes", body),
    finalizeHandover: (id: string) => send<{ note_number: string }>("POST", `/api/me/handover-notes/${enc(id)}/finalize`),
    cancelHandover: (id: string, reason: string) => send("POST", `/api/handover-notes/${enc(id)}/cancel`, { reason }),
    deleteHandover: (id: string) => send("DELETE", `/api/hcga/handover-notes/${enc(id)}`),
  };
}

export const hcga = hcgaApi();
