import { createElement as h, useState, type FormEvent } from "react";
import type { DirectoryEmployee, DirectoryPage, DirectoryQuery, ReferenceKind, ReferenceOption } from "./apiClient";
import { employeeApi, type EmployeeDetail } from "./employeeApi.ts";
import { EmployeeEditor } from "./EmployeeEditor.ts";

export type DirectoryReferences = Record<ReferenceKind, ReferenceOption[]>;

type Props = {
  query: DirectoryQuery; data: DirectoryPage | null; references: DirectoryReferences;
  counts?: { active: number; inactive: number } | null;
  loading: boolean; error: string; denied: boolean;
  onChange: (patch: Partial<DirectoryQuery>) => void;
  onPage: (page: number) => void; onRetry: () => void;
};

const statusLabel = (status: DirectoryEmployee["status"]) => status === "active" ? "Aktif" : status === "inactive" ? "Nonaktif" : "Cuti";

export function StandaloneEmployeeDirectory({ query, data, references, counts, loading, error, denied, onChange, onPage, onRetry }: Props) {
  const [searchDraft, setSearchDraft] = useState(query.search || "");
  const [advanced, setAdvanced] = useState(false);
  const [selected, setSelected] = useState<DirectoryEmployee | null>(null);
  const [detailData, setDetailData] = useState<EmployeeDetail | null>(null);
  const [detailError, setDetailError] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const exportList = async () => {
    setExporting(true); setExportError("");
    try {
      const employees = await employeeApi.exportList(query);
      const cell = (value: unknown) => `"${String(value ?? "").replace(/^([=+\-@])/, "'$1").replaceAll('"', '""')}"`;
      const columns: Array<[string, (row: DirectoryEmployee) => unknown]> = [
        ["NIK", (row) => row.employee_no], ["Nama", (row) => row.full_name],
        ["Perusahaan", (row) => row.company], ["Departemen", (row) => row.department],
        ["Divisi", (row) => row.division], ["Jabatan", (row) => row.position],
        ["Lokasi kerja", (row) => row.work_location], ["Jenis kerja", (row) => row.employment_type],
        ["Status", (row) => statusLabel(row.status)],
      ];
      const csv = [columns.map(([label]) => cell(label)).join(","),
        ...employees.map((row) => columns.map(([, value]) => cell(value(row))).join(","))].join("\r\n");
      const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a"); link.href = url;
      link.download = `armada-karyawan-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click(); URL.revokeObjectURL(url);
    } catch (cause) { setExportError(cause instanceof Error ? cause.message : "Ekspor belum tersedia."); }
    finally { setExporting(false); }
  };
  const openDetail = (employee: DirectoryEmployee) => {
    setSelected(employee); setDetailData(null); setDetailError("");
    void employeeApi.detail(employee.id).then((result) => setDetailData(result.employee))
      .catch((cause) => setDetailError(cause instanceof Error ? cause.message : "Detail belum tersedia."));
  };
  const departments = references.departments.filter((item) => !query.company_id || item.company_id === query.company_id);
  const divisions = references.divisions.filter((item) => !query.department_id || item.department_id === query.department_id);
  const positions = references.positions.filter((item) => !query.division_id || item.division_id === query.division_id);
  const maxPage = Math.max(1, Math.ceil((data?.total || 0) / query.page_size));
  const select = (label: string, key: keyof DirectoryQuery, options: ReferenceOption[]) => h("label", { key }, label,
    h("select", { value: String(query[key] || ""), onChange: (event: { target: { value: string } }) => onChange({ [key]: event.target.value }) },
      h("option", { value: "" }, `Semua ${label.toLowerCase()}`),
      ...options.map((item) => h("option", { key: item.id, value: item.id }, item.name))));
  const search = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); onChange({ search: searchDraft.trim() }); };

  const summary = h("div", { className: "employee-summary" },
    h("article", {}, h("span", {}, "Total data"), h("strong", {}, data?.total ?? "—"), h("small", {}, "Terhubung dari master karyawan")),
    h("article", {}, h("span", {}, "Karyawan aktif"), h("strong", {}, counts?.active ?? "—"), h("small", {}, "Siap untuk ESS & workflow")),
    h("article", {}, h("span", {}, "Nonaktif"), h("strong", {}, counts?.inactive ?? "—"), h("small", {}, "Riwayat tetap tersimpan")),
    h("article", {}, h("span", {}, "Struktur organisasi"), h("strong", {}, references.departments.length), h("small", {}, "Departemen dalam referensi")));
  const toolbar = h("form", { className: "employee-tools", onSubmit: search },
    h("div", { className: "search-box" }, h("span", { "aria-hidden": true }, "⌕"), h("input", {
      "aria-label": "Cari karyawan", placeholder: "Cari nama, NIK, atau jabatan", value: searchDraft, maxLength: 100,
      onChange: (event: { target: { value: string } }) => setSearchDraft(event.target.value),
    })),
    h("select", { "aria-label": "Filter status", value: query.status || "", onChange: (event: { target: { value: string } }) => onChange({ status: event.target.value as DirectoryQuery["status"] }) },
      h("option", { value: "" }, "Semua status"), h("option", { value: "active" }, "Aktif"), h("option", { value: "inactive" }, "Nonaktif"), h("option", { value: "on_leave" }, "Cuti")),
    h("button", { type: "submit", className: "outline-action" }, "Cari"),
    h("button", { type: "button", className: "outline-action", "aria-expanded": advanced, onClick: () => setAdvanced((value) => !value) }, advanced ? "Tutup filter" : "Filter lainnya"));
  const filters = advanced && h("div", { className: "standalone-directory-filters" },
    select("Perusahaan", "company_id", references.companies),
    select("Departemen", "department_id", departments),
    select("Divisi", "division_id", divisions),
    select("Jabatan", "position_id", positions),
    select("Lokasi kerja", "work_location_id", references["work-locations"]),
    select("Jenis kerja", "employment_type_id", references["employment-types"]));
  const rows = data?.items.map((employee) => h("tr", { key: employee.id },
    h("td", {}, h("b", {}, employee.full_name), h("span", {}, employee.employee_no)),
    h("td", {}, employee.company), h("td", {}, employee.position), h("td", {}, employee.department),
    h("td", {}, employee.work_location || "—"),
    h("td", {}, h("em", { className: `status-pill ${employee.status}` }, statusLabel(employee.status))),
    h("td", {}, h("button", { type: "button", className: "outline-action", onClick: () => openDetail(employee) }, "Detail"))));
  const table = h("div", { className: "employee-table-wrap" }, h("table", { className: "employee-table" },
    h("thead", {}, h("tr", {}, ...["Karyawan", "Perusahaan", "Jabatan", "Departemen", "Lokasi", "Status", "Aksi"].map((label) => h("th", { key: label }, label)))),
    h("tbody", {}, loading ? h("tr", {}, h("td", { colSpan: 7, className: "table-empty" }, "Memuat master karyawan")) : rows?.length ? rows : h("tr", {}, h("td", { colSpan: 7, className: "table-empty" }, "Tidak ada karyawan untuk filter ini.")))));
  const pages = h("div", { className: "standalone-directory-pages" },
    h("button", { type: "button", className: "outline-action", disabled: query.page <= 1, onClick: () => onPage(query.page - 1) }, "Sebelumnya"),
    h("span", {}, `Halaman ${query.page} dari ${maxPage}`),
    h("button", { type: "button", className: "outline-action", disabled: query.page >= maxPage, onClick: () => onPage(query.page + 1) }, "Berikutnya"));
  const detail = selected && h("div", { className: "modal-backdrop", role: "presentation", onMouseDown: () => setSelected(null) },
    h("section", { className: "employee-modal standalone-employee-detail", role: "dialog", "aria-modal": true, "aria-label": `Detail ${selected.full_name}`, onMouseDown: (event: { stopPropagation(): void }) => event.stopPropagation() },
      h("div", { className: "modal-heading" }, h("div", {}, h("p", { className: "eyebrow" }, "MASTER KARYAWAN"), h("h2", {}, selected.full_name), h("small", {}, selected.employee_no)),
        h("button", { type: "button", "aria-label": "Tutup detail", onClick: () => setSelected(null) }, "×")),
      detailError && h("p", { role: "alert", className: "request-feedback" }, detailError),
      !detailData && !detailError && h("p", { role: "status" }, "Memuat biodata…"),
      detailData && h("div", { className: "standalone-profile-grid" }, ...([
        ["Perusahaan", detailData.company], ["Departemen", detailData.department], ["Divisi", detailData.division],
        ["Jabatan", detailData.position], ["Lokasi kerja", detailData.work_location],
        ["Jenis kerja", detailData.employment_type], ["Status", statusLabel(detailData.status)],
        ["Tanggal masuk", detailData.join_date], ["Status siklus kerja", detailData.lifecycle_status],
        ["Tanggal lahir", detailData.birth_date], ["Tempat lahir", detailData.birth_place],
        ["Jenis kelamin", detailData.gender], ["Status perkawinan", detailData.marital_status],
        ["Nomor identitas", detailData.id_number], ["Pendidikan", detailData.education_level],
        ["Email kerja", detailData.work_email], ["Email pribadi", detailData.personal_email],
        ["Telepon", detailData.mobile_phone], ["Kontak darurat", detailData.emergency_contact_name],
        ["Telepon darurat", detailData.emergency_contact_phone],
        ...detailData.addresses.map((address) => [`Alamat ${address.address_type}`, [address.street_address, address.village, address.district, address.city, address.province, address.postal_code].filter(Boolean).join(", ")]),
      ] as Array<[string, string | null]>).map(([label, value]) => h("div", { key: label }, h("span", {}, label), h("strong", {}, value || "—")))),
      detailData && h("div", { className: "modal-actions" }, h("button", { type: "button", className: "outline-action", onClick: () => { setSelected(null); setEditing(true); } }, "Edit karyawan"))));

  return h("section", { className: "employee-master standalone-directory" },
    h("div", { className: "employee-titlebar" }, h("div", {}, h("p", { className: "eyebrow" }, "MASTER DATA · TAHAP 1"),
      h("h1", {}, "Database Karyawan"), h("p", {}, "Satu sumber data organisasi dan karyawan Armada Group.")),
      h("div", { className: "employee-master-actions" },
        h("button", { type: "button", className: "outline-action", disabled: true, title: "Laporan dinamis menunggu API standalone" }, "Laporan Dinamis"),
        h("button", { type: "button", className: "outline-action", disabled: exporting, onClick: () => void exportList() }, exporting ? "Menyiapkan…" : "Ekspor hasil"),
        h("button", { type: "button", className: "primary-action", onClick: () => setCreating(true) }, "+ Tambah Karyawan"))),
    denied ? h("p", { role: "alert" }, "Akses direktori hanya tersedia untuk admin HCGA dan Super Admin.") :
      h("div", {}, summary, exportError && h("p", { role: "alert", className: "request-feedback" }, exportError), h("div", { className: "employee-panel" }, toolbar, filters,
        error && h("div", { role: "alert", className: "request-feedback" }, h("p", {}, error), h("button", { type: "button", onClick: onRetry }, "Coba lagi")),
        table, pages)), detail,
    (creating || editing) && h(EmployeeEditor, { employee: editing ? detailData : null, references,
      onClose: () => { setCreating(false); setEditing(false); },
      onSaved: () => { setCreating(false); setEditing(false); setSelected(null); setDetailData(null); onRetry(); } }));
}
