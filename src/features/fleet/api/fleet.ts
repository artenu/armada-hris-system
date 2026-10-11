import { standaloneAuthClient, type StandaloneAuthClient } from "../../../lib/api/client.ts";
import { endpoint, upsert } from "../../../lib/api/ops.ts";
import { toResult } from "../../../lib/api/result.ts";
import type { FileLink } from "../../../lib/api/training.ts";

// Fleet (Aset Management): fleet viewers read, fleet editors (HCGA or FULL
// grant) mutate, HCGA manages access grants. Files go through Node storage.
export function fleetApi(client: StandaloneAuthClient = standaloneAuthClient) {
  const get = (path: string) => endpoint(client, "GET", path);
  const post = (path: string) => endpoint(client, "POST", path);
  const put = (path: string) => endpoint(client, "PUT", path);
  const del = (path: string) => endpoint(client, "DELETE", path);
  const b = "/api/fleet";
  return {
    getMyFleetAccess: get("/api/me/fleet-access"),
    getFleetWorkspace: get(`${b}/workspace`),
    employeeOptions: get(`${b}/employee-options`),
    listFleetAssetDocuments: get(`${b}/documents`),
    listFleetDamageTypes: get(`${b}/damage-types`),
    getFleetServiceWorkspace: get(`${b}/service-workspace`),
    getFleetTireWorkspace: get(`${b}/tire-workspace`),
    getFleetServiceDashboardMonthly: get(`${b}/service-dashboard`),
    getFleetServiceCards: get(`${b}/service-cards`),
    listFleetRepairTimeEstimates: get(`${b}/repair-time-estimates`),
    getFleetRepairCalendar: get(`${b}/repair-calendar`),
    getFleetInspectionSchedule: get(`${b}/inspection-schedule`),
    listFleetMechanics: get(`${b}/mechanics`),
    listFleetInspectionForms: get(`${b}/inspection-forms`),
    getFleetInspectionForm: get(`${b}/inspection-forms/:p_id`),
    getFleetInspectionCycleChecklist: get(`${b}/inspection-cycle-checklist`),
    getFleetTireHistory: get(`${b}/tires/:p_tire_id/history`),
    listFleetAccessGrants: get(`${b}/access-grants`),
    setFleetAccessGrant: put(`${b}/access-grants/:p_employee_id`),
    listEmployeeActiveKpiItems: get(`${b}/employees/:p_employee_id/kpi-items`),
    recordServiceKpiEvidence: post(`${b}/service-orders/:p_service_order_id/kpi-evidence`),
    saveFleetUnit: upsert(client, `${b}/units`),
    setFleetUnitStatus: put(`${b}/units/:p_id/status`),
    deleteFleetUnit: del(`${b}/units/:p_id`),
    releaseUnitAssignment: post(`${b}/units/:p_unit_id/release-assignment`),
    saveFleetDriver: upsert(client, `${b}/drivers`),
    setFleetDriverStatus: put(`${b}/drivers/:p_id/status`),
    deleteFleetDriver: del(`${b}/drivers/:p_id`),
    assignUnitToDriver: post(`${b}/assignments`),
    setFleetInspectionPeriodUnits: post(`${b}/inspection-period-units`),
    saveFleetInspectionSchedule: upsert(client, `${b}/inspection-schedule`),
    startFleetInspectionForm: post(`${b}/inspection-forms`),
    saveFleetInspectionForm: put(`${b}/inspection-forms/:p_id`),
    startRepairFromFinding: post(`${b}/findings/:p_finding_id/repair`),
    saveFleetServiceOrder: upsert(client, `${b}/service-orders`),
    deleteFleetServiceOrder: del(`${b}/service-orders/:p_id`),
    startFleetServiceRepair: post(`${b}/service-orders/:p_id/start`),
    finishFleetServiceRepair: post(`${b}/service-orders/:p_id/finish`),
    saveFleetTire: upsert(client, `${b}/tires`),
    recordTireEvent: post(`${b}/tire-events`),
    addTireInspection: post(`${b}/tire-inspections`),
    saveFleetAssetDocument: upsert(client, `${b}/documents`),
    deleteFleetAssetDocument: del(`${b}/documents/:p_id`),
    uploadDocument: (ownerType: string, ownerId: string, file: File) =>
      toResult(client.uploadOperation<{ path: string; file_name: string }>(`${b}/documents/files/${encodeURIComponent(ownerType)}/${encodeURIComponent(ownerId)}`, file, file.name)),
    documentLink: (documentId: string, download = false) =>
      toResult(client.requestOperation<FileLink>(`${b}/documents/${encodeURIComponent(documentId)}/link`, "POST", { download })),
  };
}

export const fleet = fleetApi();
