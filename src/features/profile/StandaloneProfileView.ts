import { createElement as h, useEffect, useState } from "react";
import type { StandaloneProfile } from "../../lib/api/apiClient";
import { essApi, servedByApi } from "../../lib/api/ess.ts";
import { addressSummary } from "./profileFacts.ts";

type Employee = NonNullable<StandaloneProfile["employee"]>;

function display(value: string | null | undefined) {
  return value?.trim() || "Belum tersedia";
}

function date(value: string | null | undefined) {
  if (!value) return "Belum tersedia";
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? display(value) : parsed.toLocaleDateString("id-ID");
}

function initials(name: string | null) {
  return (name || "K").split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
}

function details(employee: Employee): Array<[string, string]> {
  return [
    ["Nomor karyawan", display(employee.employee_no)],
    ["Email kerja", display(employee.work_email)],
    ["Perusahaan", display(employee.company)],
    ["Departemen / Divisi", [employee.department, employee.division].filter(Boolean).join(" / ") || "Belum tersedia"],
    ["Jabatan / Grade", [employee.position, employee.grade].filter(Boolean).join(" / ") || "Belum tersedia"],
    ["Lokasi kerja", display(employee.work_location)],
    ["Status kerja", [employee.employment_type, employee.employment_status].filter(Boolean).join(" · ") || "Belum tersedia"],
    ["Tanggal bergabung", date(employee.join_date)],
    ["Kontak", display(employee.phone)],
    ["Email pribadi", display(employee.personal_email)],
    ["Tempat, tanggal lahir", [employee.birth_place, employee.birth_date ? date(employee.birth_date) : null].filter(Boolean).join(", ") || "Belum tersedia"],
    ["Jenis kelamin / Status", [employee.gender, employee.marital_status].filter(Boolean).join(" · ") || "Belum tersedia"],
    ["Kontak darurat", [employee.emergency_contact_name, employee.emergency_contact_phone].filter(Boolean).join(" · ") || "Belum tersedia"],
  ];
}

export function StandaloneProfileView({ profile, summaryOnly = false, verified = false, extraDetails = [] }: {
  profile: StandaloneProfile; summaryOnly?: boolean; verified?: boolean; extraDetails?: Array<[string, string]> }) {
  const employee = profile.employee;
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  useEffect(() => {
    setPhotoUrl(null);
    if (!employee) return;
    let active = true;
    void essApi().profilePhotoLink().then(({ data }) => {
      const url = data?.url;
      if (active) setPhotoUrl(servedByApi(url) ? url || null : null);
    });
    return () => { active = false; };
  }, [employee?.employee_id]);
  if (!employee) return h("div", { className: "ess-empty" }, "Akun ini belum terhubung ke data karyawan. Hubungi HCGA.");

  return h("section", { className: "ess-detail-page standalone-ess-profile" },
    h("div", { className: "employee-titlebar" }, h("div", null,
      h("p", { className: "eyebrow" }, "PROFIL SAYA"),
      h("h1", null, "Data pribadi & pekerjaan"),
      h("p", null, "Data pekerjaan berasal dari master HCGA dan tidak dapat diubah oleh karyawan.")),
      photoUrl && h("img", { className: "profile-editor-photo", src: photoUrl, alt: "Foto profil saya" })),
    h("div", { className: "ess-profile-overview ess-work-summary" },
      ([ ["Nama lengkap", employee.full_name], ["Nomor karyawan", employee.employee_no], ["Perusahaan", employee.company], ["Jabatan", employee.position] ] as const)
        .map(([label, value]) => h("article", { key: label }, h("span", null, label), h("strong", null, display(value))))),
    !summaryOnly && h("div", { className: "verified-profile-view" },
      h("aside", { className: "profile-identity-card" },
        h("div", { className: "profile-photo" }, photoUrl
          ? h("img", { src: photoUrl, alt: "Foto profil saya" })
          : h("span", null, initials(employee.full_name))),
        h("div", null, h("h2", null, display(employee.full_name)),
          h("p", null, `${display(employee.employee_no)} · ${display(employee.position)}`),
          h("strong", null, verified ? "Terverifikasi HCGA" : "Data master HCGA"))),
      h("div", { className: "profile-facts" },
        [...details(employee), ...extraDetails].map(([label, value]) => h("article", { key: label }, h("span", null, label), h("b", null, value)))),
      profile.addresses.length > 0 && h("div", { className: "profile-addresses" },
        profile.addresses.map((address) => h("article", { key: address.address_type },
          h("span", null, address.address_type === "ktp" ? "Alamat KTP" : "Alamat domisili"),
          h("b", null, addressSummary(address)))))));
}
