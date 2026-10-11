import type { StandaloneProfile } from "../../lib/api/apiClient";

export function profileFacts(profile: StandaloneProfile) {
  const employee = profile.employee;
  const fields: Array<[string, string | null | undefined]> = [
    ["Nama lengkap", employee?.full_name],
    ["Nomor karyawan", employee?.employee_no],
    ["Perusahaan", employee?.company],
    ["Departemen", employee?.department],
    ["Divisi", employee?.division],
    ["Jabatan", employee?.position],
    ["Lokasi kerja", employee?.work_location],
    ["Email kerja", employee?.work_email],
    ["Telepon", employee?.phone],
    ["Status kerja", employee?.employment_status],
  ];
  return fields.map(([label, value]) => ({ label, value: value || "Belum tersedia" }));
}

export function addressSummary(address: StandaloneProfile["addresses"][number]) {
  return [address.street_address, address.village, address.district,
    address.city, address.province, address.postal_code].filter(Boolean).join(", ") || "Belum tersedia";
}
