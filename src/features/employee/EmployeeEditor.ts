"use client";
import { createElement as h, useState, type ChangeEvent, type FormEvent } from "react";
import { AuthApiError, type ReferenceKind, type ReferenceOption } from "../../lib/api/apiClient.ts";
import { employeeApi, type EmployeeDetail, type EmployeeDraft } from "./api/employeeApi.ts";

export function EmployeeEditor({ employee, references, onClose, onSaved }: {
  employee?: EmployeeDetail | null; references: Record<ReferenceKind, ReferenceOption[]>;
  onClose: () => void; onSaved: (employee: EmployeeDetail) => void;
}) {
  const [draft, setDraft] = useState<EmployeeDraft>({
    employee_no: employee?.employee_no || "", full_name: employee?.full_name || "",
    position_id: employee?.position_id || "", work_location_id: employee?.work_location_id || "",
    employment_type_id: employee?.employment_type_id || "", join_date: employee?.join_date || null,
    work_email: employee?.work_email || null, status: employee?.status || "active",
    inactive_date: employee?.inactive_date || null, note: null,
    employment_relationship: employee?.employment_relationship === "pkwt" ? "pkwt" : "pkwtt",
    probation_months: 3, contract_start: null, contract_end: null, contract_no: null,
    ptkp_code: "TK/0", education_level: employee?.education_level || null,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<EmployeeDraft>) => setDraft((value) => ({ ...value, ...patch }));
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const base = { full_name: draft.full_name, position_id: draft.position_id,
        work_location_id: draft.work_location_id, employment_type_id: draft.employment_type_id,
        join_date: draft.join_date, work_email: draft.work_email };
      const join = draft.join_date || new Date().toISOString().slice(0, 10);
      const probationEnd = new Date(`${join}T00:00:00`);
      probationEnd.setMonth(probationEnd.getMonth() + (draft.probation_months || 3));
      probationEnd.setDate(probationEnd.getDate() - 1);
      const probationDate = `${probationEnd.getFullYear()}-${String(probationEnd.getMonth() + 1).padStart(2, "0")}-${String(probationEnd.getDate()).padStart(2, "0")}`;
      const result = employee
        ? await employeeApi.update(employee.id, { ...base, status: draft.status,
          inactive_date: draft.status === "inactive" ? draft.inactive_date : null, note: draft.note,
          education_level: draft.education_level })
        : await employeeApi.create({ ...base, employee_no: draft.employee_no, join_date: join,
          employment_relationship: draft.employment_relationship,
          probation_end: draft.employment_relationship === "pkwtt" ? probationDate : null,
          contract_start: draft.employment_relationship === "pkwt" ? draft.contract_start : null,
          contract_end: draft.employment_relationship === "pkwt" ? draft.contract_end : null,
          contract_no: draft.employment_relationship === "pkwt" ? draft.contract_no : null,
          ptkp_code: draft.ptkp_code, education_level: draft.education_level });
      onSaved(result.employee);
    } catch (cause) {
      setError(cause instanceof AuthApiError
        ? cause.detail || ({ DUPLICATE: "NIK atau email sudah digunakan.", FORBIDDEN: "Akses perubahan karyawan ditolak.",
          REFERENCE_INVALID: "Jabatan, lokasi, atau jenis pegawai tidak valid." }[cause.code] || "Data belum dapat disimpan. Periksa isian dan status karyawan.")
        : "Data belum dapat disimpan. Silakan coba lagi.");
    } finally { setBusy(false); }
  }
  const select = (kind: ReferenceKind, value: string, label: string, change: (value: string) => void) =>
    h("label", {}, label, h("select", { required: true, value, onChange: (event: ChangeEvent<HTMLSelectElement>) => change(event.target.value) },
      h("option", { value: "" }, `Pilih ${label.toLowerCase()}`),
      ...references[kind].map((item) => h("option", { key: item.id, value: item.id }, item.name))));
  const input = (label: string, type: string, value: string, change: (value: string) => void, required = false) =>
    h("label", {}, label, h("input", { type, value, required, onChange: (event: ChangeEvent<HTMLInputElement>) => change(event.target.value) }));
  return h("div", { className: "modal-backdrop", onMouseDown: onClose },
    h("form", { className: "employee-modal", role: "dialog", "aria-modal": true,
      "aria-label": employee ? "Edit karyawan" : "Tambah karyawan",
      onMouseDown: (event: { stopPropagation(): void }) => event.stopPropagation(), onSubmit: (event: FormEvent) => void submit(event) },
    h("div", { className: "modal-heading" },
      h("div", {}, h("p", { className: "eyebrow" }, "MASTER KARYAWAN"), h("h2", {}, employee ? "Edit karyawan" : "Tambah karyawan")),
      h("button", { type: "button", "aria-label": "Tutup", onClick: onClose }, "×")),
    h("div", { className: "form-grid" },
      !employee && input("NIK", "text", draft.employee_no || "", (employee_no) => set({ employee_no }), true),
      input("Nama lengkap", "text", draft.full_name, (full_name) => set({ full_name }), true),
      select("positions", draft.position_id, "Jabatan", (position_id) => set({ position_id })),
      select("work-locations", draft.work_location_id, "Lokasi kerja", (work_location_id) => set({ work_location_id })),
      select("employment-types", draft.employment_type_id, "Jenis pegawai", (employment_type_id) => set({ employment_type_id })),
      !employee && h("label", {}, "Hubungan kerja", h("select", { value: draft.employment_relationship,
        onChange: (event: ChangeEvent<HTMLSelectElement>) => set({ employment_relationship: event.target.value as "pkwtt" | "pkwt" }) },
        h("option", { value: "pkwtt" }, "PKWTT · mulai Probation"), h("option", { value: "pkwt" }, "PKWT · Karyawan Kontrak"))),
      !employee && draft.employment_relationship === "pkwtt" && h("label", {}, "Masa probation (bulan)",
        h("input", { type: "number", min: 1, max: 12, required: true, value: draft.probation_months,
          onChange: (event: ChangeEvent<HTMLInputElement>) => set({ probation_months: Number(event.target.value) }) })),
      !employee && draft.employment_relationship === "pkwt" && h("label", {}, "No. kontrak",
        h("input", { value: draft.contract_no || "", onChange: (event: ChangeEvent<HTMLInputElement>) => set({ contract_no: event.target.value || null }) })),
      !employee && draft.employment_relationship === "pkwt" && input("Awal Kontrak I", "date", draft.contract_start || "", value => set({ contract_start: value || null }), true),
      !employee && draft.employment_relationship === "pkwt" && input("Akhir Kontrak I", "date", draft.contract_end || "", value => set({ contract_end: value || null }), true),
      !employee && h("label", {}, "PTKP", h("select", { value: draft.ptkp_code || "TK/0",
        onChange: (event: ChangeEvent<HTMLSelectElement>) => set({ ptkp_code: event.target.value }) },
        ...["TK/0","K/0","K/1","K/2","K/3"].map(value => h("option", { key: value, value }, value)))),
      h("label", {}, "Pendidikan terakhir", h("select", { value: draft.education_level || "",
        onChange: (event: ChangeEvent<HTMLSelectElement>) => set({ education_level: event.target.value || null }) },
        h("option", { value: "" }, "Belum diisi"),
        ...["SD","SMP","SMA/SMK","D1","D2","D3","D4","S1","S2","S3"].map(value => h("option", { key: value, value }, value)))),
      input("Tanggal masuk", "date", draft.join_date || "", (join_date) => set({ join_date: join_date || null })),
      input("Email kerja", "email", draft.work_email || "", (work_email) => set({ work_email: work_email || null })),
      employee && h("label", {}, "Status", h("select", { value: draft.status,
        onChange: (event: ChangeEvent<HTMLSelectElement>) => set({ status: event.target.value as EmployeeDetail["status"] }) },
        h("option", { value: "active" }, "Aktif"), h("option", { value: "on_leave" }, "Cuti"), h("option", { value: "inactive" }, "Nonaktif"))),
      employee && draft.status === "inactive" && input("Tanggal nonaktif", "date", draft.inactive_date || "", (inactive_date) => set({ inactive_date: inactive_date || null })),
      employee && input("Catatan perubahan", "text", draft.note || "", (note) => set({ note: note || null }))),
    error && h("p", { className: "request-feedback", role: "alert" }, error),
    h("div", { className: "modal-actions" }, h("button", { type: "button", onClick: onClose }, "Batal"),
      h("button", { type: "submit", className: "primary-action", disabled: busy }, busy ? "Menyimpan…" : "Simpan"))));
}
