import { standaloneAuthClient, type StandaloneAuthClient } from "../../../lib/api/client.ts";
import { toResult, enc } from "../../../lib/api/result.ts";

type Body = Record<string, unknown>;

// Employee self-service (own items, verification) and HCGA asset lifecycle.
export function inventoryApi(client: StandaloneAuthClient = standaloneAuthClient) {
  const send = <T = unknown>(method: "POST" | "PUT" | "DELETE", path: string, body?: Body) => toResult(client.requestOperation<T>(path, method, body));
  return {
    workspace: (admin: boolean) => toResult(client.requestOperation(admin ? "/api/inventory/workspace" : "/api/me/inventory")),
    register: (body: Body) => send("POST", "/api/inventory/assets", body),
    update: (assetId: string, body: Body) => send("PUT", `/api/inventory/assets/${enc(assetId)}`, body),
    remove: (assetId: string) => send("DELETE", `/api/inventory/assets/${enc(assetId)}`),
    cancelAssignment: (assetId: string) => send("POST", `/api/inventory/assets/${enc(assetId)}/cancel-assignment`),
    assign: (assetId: string, employeeId: string) => send("POST", `/api/inventory/assets/${enc(assetId)}/assign`, { employee_id: employeeId }),
    createAndAssign: (body: Body) => send("POST", "/api/inventory/assignments", body),
    issueReceipt: (employeeId: string) => send("POST", `/api/inventory/employees/${enc(employeeId)}/receipts`),
    processReturn: (assetId: string, body: Body) => send("POST", `/api/inventory/assets/${enc(assetId)}/return`, body),
    writeOff: (assetId: string, body: Body) => send("POST", `/api/inventory/assets/${enc(assetId)}/write-off`, body),
    verify: (handoverId: string, body: Body) => send("POST", `/api/me/inventory/handovers/${enc(handoverId)}/verify`, body),
  };
}

export const inventory = inventoryApi();
