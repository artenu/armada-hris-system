"use client";
import { createElement as h, useState, type ChangeEvent, type FormEvent } from "react";
import { AuthApiError, type ReferenceKind, type ReferenceOption } from "./apiClient.ts";
import { employeeApi, type EmployeeDetail, type EmployeeDraft } from "./employeeApi.ts";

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
      const result = employee
        ? await employeeApi.update(employee.id, { ...base, status: draft.status,
          inactive_date: draft.status === "inactive" ? draft.inactive_date : null, note: draft.note })
        : await employeeApi.create({ ...base, employee_no: draft.employee_no });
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
