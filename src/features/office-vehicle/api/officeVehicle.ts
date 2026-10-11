import { standaloneAuthClient, type StandaloneAuthClient } from "../../../lib/api/client.ts";
import { endpoint, upsert } from "../../../lib/api/ops.ts";
import { toResult } from "../../../lib/api/result.ts";
import type { FileLink } from "../../../lib/api/training.ts";

export type UploadedPhoto = { path: string; url: string; expires_in: number };

// Office vehicles (Inventaris Kantor): usage start/end by employees, vehicle and
// oil-change administration by HCGA, recaps for HCGA/director. Photos are stored
// through the Node storage interface; an upload returns a short preview link.
export function officeVehicleApi(client: StandaloneAuthClient = standaloneAuthClient) {
  const get = (path: string) => endpoint(client, "GET", path);
  const post = (path: string) => endpoint(client, "POST", path);
  const b = "/api/office-vehicles";
  const previews = new Map<string, string>();
  return {
    getOfficeVehicleWorkspace: get(`${b}/workspace`),
    listOfficeVehicleEmployeeOptions: get(`${b}/employee-options`),
    saveOfficeVehicle: upsert(client, b),
    vehicleNotes: get(`${b}/:p_id/notes`),
    oilHistory: get(`${b}/:p_vehicle_id/oil-changes`),
    recordOfficeVehicleOilChange: post(`${b}/:p_vehicle_id/oil-changes`),
    updateOfficeVehicleOilChange: endpoint(client, "PUT", `${b}/oil-changes/:p_change_id`),
    getOfficeVehicleHistory: get(`${b}/history`),
    getOfficeVehicleMonthlyRecap: get(`${b}/recap`),
    getOfficeVehicleUsageDetailBatch: get(`${b}/usage-batch`),
    getOfficeVehicleUsageDetail: get(`${b}/usages/:p_usage_id`),
    startOfficeVehicleUsage: post(`${b}/:p_vehicle_id/usages`),
    endOfficeVehicleUsage: post(`${b}/usages/:p_usage_id/end`),
    /** folder: pakai | kembali | bbm | body/<pakai|kembali>/<side> (legacy layout). */
    uploadPhoto: async (vehicleId: string, folder: string, file: File) => {
      const result = await toResult(client.uploadOperation<UploadedPhoto>(`${b}/${encodeURIComponent(vehicleId)}/photos/${folder.split("/").join(".")}`, file, file.name));
      if (result.data) previews.set(result.data.path, result.data.url);
      return result;
    },
    uploadStnkPhoto: (key: string, file: File) => toResult(client.uploadOperation<UploadedPhoto>(`${b}/stnk/${encodeURIComponent(key)}/photos`, file, file.name)),
    /** Freshly uploaded drafts use their preview link; saved photos are re-authorized. */
    photoLink: (path: string) => {
      const cached = previews.get(path);
      if (cached) { previews.delete(path); return Promise.resolve({ data: { url: cached, expires_in: 300 } as FileLink, error: null }); }
      return toResult(client.requestOperation<FileLink>(`${b}/photos/link`, "POST", { path }));
    },
  };
}

export const officeVehicle = officeVehicleApi();
