import { createElement as h, useState, type FormEvent } from "react";
import type { DirectoryPage, DirectoryQuery, ReferenceKind, ReferenceOption } from "./apiClient";

export type DirectoryReferences = Record<ReferenceKind, ReferenceOption[]>;

type Props = {
  query: DirectoryQuery; data: DirectoryPage | null; references: DirectoryReferences;
  loading: boolean; error: string; denied: boolean;
  onChange: (patch: Partial<DirectoryQuery>) => void;
  onPage: (page: number) => void; onRetry: () => void;
};

export function StandaloneEmployeeDirectory(props: Props) {
  const { query, data, references, loading, error, denied, onChange, onPage, onRetry } = props;
  const [searchDraft, setSearchDraft] = useState(query.search || "");
  const departments = references.departments.filter((item) => !query.company_id || item.company_id === query.company_id);
  const divisions = references.divisions.filter((item) => !query.department_id || item.department_id === query.department_id);
  const positions = references.positions.filter((item) => !query.division_id || item.division_id === query.division_id);
  const select = (label: string, key: keyof DirectoryQuery, options: ReferenceOption[]) => h("label", { key }, label,
    h("select", { value: String(query[key] || ""), onChange: (event: { target: { value: string } }) => onChange({ [key]: event.target.value }) },
      h("option", { value: "" }, `Semua ${label.toLowerCase()}`),
      options.map((item) => h("option", { key: item.id, value: item.id }, item.name))));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); onChange({ search: searchDraft.trim() });
  };
  const maxPage = Math.max(1, Math.ceil((data?.total || 0) / query.page_size));
  const headers = ["Karyawan", "Perusahaan", "Departemen", "Divisi", "Jabatan", "Lokasi", "Jenis kerja", "Status"];
  const rows = data?.items.map((employee) => h("tr", { key: employee.id },
    h("td", null, h("strong", null, employee.full_name), h("small", null, employee.employee_no)),
    h("td", null, employee.company), h("td", null, employee.department),
    h("td", null, employee.division), h("td", null, employee.position),
    h("td", null, employee.work_location || "—"),
    h("td", null, employee.employment_type || "—"),
    h("td", null, employee.status === "active" ? "Aktif" : employee.status === "inactive" ? "Nonaktif" : "Cuti")));
  const table = h("div", { className: "standalone-directory-table-wrap" },
    h("table", { className: "standalone-directory-table" },
      h("thead", null, h("tr", null, headers.map((name) => h("th", { key: name }, name)))),
      h("tbody", null, rows)));
  const pages = h("div", { className: "standalone-directory-pages" },
    h("button", { type: "button", disabled: query.page <= 1, onClick: () => onPage(query.page - 1) }, "Sebelumnya"),
    h("span", null, `Halaman ${query.page} dari ${maxPage}`),
    h("button", { type: "button", disabled: query.page >= maxPage, onClick: () => onPage(query.page + 1) }, "Berikutnya"));
  const form = h("form", { className: "standalone-directory-filters", onSubmit: submit },
    h("label", null, "Cari nama, nomor, atau jabatan",
      h("input", { value: searchDraft, maxLength: 100,
        onChange: (event: { target: { value: string } }) => setSearchDraft(event.target.value) })),
    h("button", { type: "submit" }, "Cari"),
    select("Perusahaan", "company_id", references.companies),
    select("Departemen", "department_id", departments),
    select("Divisi", "division_id", divisions),
    select("Jabatan", "position_id", positions),
    select("Lokasi kerja", "work_location_id", references["work-locations"]),
    select("Jenis kerja", "employment_type_id", references["employment-types"]),
    h("label", null, "Status", h("select", { value: query.status || "",
      onChange: (event: { target: { value: string } }) => onChange({ status: event.target.value as DirectoryQuery["status"] }) },
      h("option", { value: "" }, "Semua status"), h("option", { value: "active" }, "Aktif"),
      h("option", { value: "inactive" }, "Nonaktif"), h("option", { value: "on_leave" }, "Cuti"))));

  return h("div", { className: "standalone-directory" },
    h("h1", null, "Database Karyawan"), h("p", null, "Direktori organisasi dan karyawan"),
    denied ? h("p", { role: "alert" }, "Akses direktori hanya tersedia untuk admin HCGA dan Super Admin.") :
      h("div", null, form,
        error && h("div", { role: "alert" }, h("p", null, error),
          h("button", { type: "button", onClick: onRetry }, "Coba lagi")),
        loading && h("p", null, "Memuat karyawan..."),
        !loading && data && h("div", null, h("p", null, `${data.total} karyawan ditemukan`),
          data.items.length ? table : h("p", null, "Tidak ada karyawan untuk filter ini."), pages)));
}
