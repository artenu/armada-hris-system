import { standaloneAuthClient, type StandaloneAuthClient } from "./client.ts";
import { toResult, enc } from "./result.ts";

type Body = Record<string, unknown>;
export type FileLink = { url: string; expires_in: number; file_name?: string };

// Training sessions/participants/attendance/materials. Binaries go through the
// Node storage interface; links are short-lived and signed by the API.
export function trainingApi(client: StandaloneAuthClient = standaloneAuthClient) {
  const get = <T = unknown>(path: string) => toResult(client.requestOperation<T>(path));
  const send = <T = unknown>(method: "POST" | "PUT" | "DELETE", path: string, body?: Body) => toResult(client.requestOperation<T>(path, method, body));
  return {
    myWorkspace: () => get("/api/me/training"),
    workspace: () => get("/api/training/workspace"),
    sessionDetail: (id: string) => get(`/api/training/sessions/${enc(id)}`),
    saveSession: (id: string | null, body: Body) => id ? send("PUT", `/api/training/sessions/${enc(id)}`, body) : send("POST", "/api/training/sessions", body),
    deleteSession: (id: string) => send("DELETE", `/api/training/sessions/${enc(id)}`),
    employeeOptions: () => get<{ items: unknown[] }>("/api/training/employee-options"),
    addParticipants: (sessionId: string, employeeIds: string[]) => send("POST", `/api/training/sessions/${enc(sessionId)}/participants`, { employee_ids: employeeIds }),
    updateAttendance: (participantId: string, status: string) => send("PUT", `/api/training/participants/${enc(participantId)}/attendance`, { status }),
    removeParticipant: (participantId: string) => send("DELETE", `/api/training/participants/${enc(participantId)}`),
    uploadMaterial: (sessionId: string, file: File) => toResult(client.uploadOperation<{ id: string }>(`/api/training/sessions/${enc(sessionId)}/materials`, file, file.name)),
    deleteMaterial: (materialId: string) => send("DELETE", `/api/training/materials/${enc(materialId)}`),
    setVisibility: (materialId: string, visible: boolean) => send("PUT", `/api/training/materials/${enc(materialId)}/visibility`, { visible }),
    materialLink: (materialId: string) => send<FileLink>("POST", `/api/training/materials/${enc(materialId)}/link`),
  };
}

export const training = trainingApi();
