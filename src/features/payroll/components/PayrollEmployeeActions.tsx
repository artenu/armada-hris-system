"use client";
import { useState } from "react";
import { payrollApi } from "../api/payroll.ts";
import type { PayrollDetail, PayrollDirectDeduction } from "../types.ts";

type Override = { payroll_result_id?: string; pph_mode?: string; pph_manual_amount?: number; lateness_mode?: string; lateness_occurrences?: number; lateness_manual_amount?: number; reason?: string };
type Dialog = "remove" | "override" | "deduction" | "zero-note";

const DIALOG_LABEL: Record<Dialog, { eyebrow: string; aria: string }> = {
  remove: { eyebrow: "ROSTER PAYROLL", aria: "Keluarkan karyawan dari payroll" },
  override: { eyebrow: "OVERRIDE TERKONTROL", aria: "Override payroll" },
  deduction: { eyebrow: "POTONGAN LANGSUNG", aria: "Potongan langsung" },
  "zero-note": { eyebrow: "GAJI NOL", aria: "Keterangan gaji nol" },
};

export function PayrollEmployeeActions({ row, runId, editable, noteEditable, busy, override, directDeduction, mutate }: {
  row: PayrollDetail; runId: string; editable: boolean; noteEditable: boolean; busy: boolean; override?: Override;
  directDeduction?: PayrollDirectDeduction;
  mutate: (action: () => ReturnType<typeof payrollApi.calculate>, success: string) => Promise<boolean>;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [reason, setReason] = useState("");
  const [pphMode, setPphMode] = useState("employee");
  const [pphAmount, setPphAmount] = useState("");
  const [lateMode, setLateMode] = useState("system");
  const [lateCount, setLateCount] = useState("");
  const [lateAmount, setLateAmount] = useState("");
  const [deductionAmount, setDeductionAmount] = useState("");
  const zeroPay = Number(row.net_pay || 0) === 0;
  function openOverride() {
    setPphMode(override?.pph_mode || "employee"); setPphAmount(String(override?.pph_manual_amount ?? ""));
    setLateMode(override?.lateness_mode || "system"); setLateCount(String(override?.lateness_occurrences ?? ""));
    setLateAmount(String(override?.lateness_manual_amount ?? "")); setReason(""); setDialog("override");
  }
  function openDeduction() {
    setDeductionAmount(directDeduction ? String(directDeduction.amount) : "");
    setReason(directDeduction?.note || ""); setDialog("deduction");
  }
  const amount = Number(deductionAmount || 0);
  const removingDeduction = dialog === "deduction" && amount === 0;
  const invalid = !dialog || busy
    || (dialog === "deduction" ? (deductionAmount === "" || amount < 0 || (!removingDeduction && reason.trim().length < 5))
      : dialog === "zero-note" ? false
      : reason.trim().length < 5 || (dialog === "override" && ((pphMode === "manual" && pphAmount === "") || (lateMode === "manual" && lateAmount === "") || (lateMode === "occurrences" && lateCount === ""))));
  async function submit() {
    if (!dialog || invalid) return;
    const note = reason.trim();
    const action = dialog === "remove"
      ? () => payrollApi.removeEmployee({ p_run_id: runId, p_employee_id: row.employee_id, p_reason: note })
      : dialog === "deduction"
        ? () => payrollApi.directDeduction({ p_run_id: runId, p_employee_id: row.employee_id, p_amount: amount, p_note: removingDeduction ? null : note })
        : dialog === "zero-note"
          ? () => payrollApi.zeroPayNote({ p_result_id: row.id, p_note: note || null })
          : () => payrollApi.override({ p_result_id: row.id, p_pph_mode: pphMode,
              p_pph_manual_amount: pphMode === "manual" ? Number(pphAmount) : null,
              p_lateness_mode: lateMode, p_lateness_occurrences: lateMode === "occurrences" ? Number(lateCount) : null,
              p_lateness_manual_amount: lateMode === "manual" ? Number(lateAmount) : null, p_reason: note });
    const success = dialog === "remove" ? `${row.full_name} dikeluarkan dari roster.`
      : dialog === "deduction" ? (removingDeduction ? `Potongan langsung ${row.full_name} dihapus.` : `Potongan langsung ${row.full_name} disimpan.`) + " Jalankan Hitung payroll agar netto diperbarui."
      : dialog === "zero-note" ? `Keterangan gaji nol ${row.full_name} disimpan.`
      : `Override ${row.full_name} disimpan.`;
    if (await mutate(action, success)) { setDialog(null); setReason(""); }
  }
  if (!editable && !(noteEditable && zeroPay)) return null;
  return <>
    {editable && <button type="button" className="outline-action" disabled={busy} onClick={openOverride}>Override</button>}
    {editable && <button type="button" className="outline-action" disabled={busy} onClick={openDeduction}>Potongan langsung</button>}
    {noteEditable && zeroPay && <button type="button" className="outline-action" disabled={busy} title="Keterangan untuk karyawan dengan gaji diterima Rp 0" onClick={() => { setReason(row.payment_note || ""); setDialog("zero-note"); }}>Keterangan gaji nol</button>}
    {editable && <button type="button" className="reject-button" disabled={busy} onClick={() => { setReason(""); setDialog("remove"); }}>Keluarkan</button>}
    {dialog && <div className="modal-backdrop" onMouseDown={() => { if (!busy) setDialog(null); }}><div className="employee-modal payroll-action-dialog" role="dialog" aria-modal="true" aria-label={DIALOG_LABEL[dialog].aria} onMouseDown={(e) => e.stopPropagation()}>
      <div className="modal-heading"><div><p className="eyebrow">{DIALOG_LABEL[dialog].eyebrow}</p><h2>{row.full_name}</h2><small>{row.employee_no}</small></div><button disabled={busy} onClick={() => setDialog(null)} aria-label="Tutup">×</button></div>
      {dialog === "remove" && <p>Karyawan ini akan dikeluarkan dari draft payroll periode yang dipilih. Perubahan dicatat dalam histori.</p>}
      {dialog === "override" && <div className="override-grid"><label>PPh21<select value={pphMode} onChange={(e) => setPphMode(e.target.value)}><option value="employee">Dibebankan ke karyawan</option><option value="company">Ditanggung perusahaan</option><option value="manual">Nominal manual</option></select></label>{pphMode === "manual" && <label>Nominal PPh manual<input type="number" min="0" value={pphAmount} onChange={(e) => setPphAmount(e.target.value)} /></label>}<label>Denda keterlambatan<select value={lateMode} onChange={(e) => setLateMode(e.target.value)}><option value="system">Ikuti sistem</option><option value="waived">Bebaskan denda</option><option value="occurrences">Jumlah kejadian</option><option value="manual">Nominal manual</option></select></label>{lateMode === "occurrences" && <label>Jumlah kejadian<input type="number" min="0" max={row.chargeable_late_occurrences ?? undefined} value={lateCount} onChange={(e) => setLateCount(e.target.value)} /></label>}{lateMode === "manual" && <label>Nominal denda<input type="number" min="0" value={lateAmount} onChange={(e) => setLateAmount(e.target.value)} /></label>}</div>}
      {dialog === "deduction" && <><p>Potongan di luar kasbon, deposit, dan BPJS — misalnya ganti rugi. Isi 0 untuk menghapus. Netto diperbarui saat payroll dihitung ulang.</p><label>Nominal potongan<input type="number" min="0" step="1" autoFocus value={deductionAmount} onChange={(e) => setDeductionAmount(e.target.value)} /></label></>}
      {dialog === "zero-note" && <p>Keterangan ini tampil untuk HCGA pada karyawan dengan gaji diterima Rp 0. Kosongkan untuk menghapus.</p>}
      {!(dialog === "deduction" && removingDeduction) && <label>{dialog === "deduction" ? "Keterangan potongan" : dialog === "zero-note" ? "Keterangan" : "Alasan perubahan"}<textarea required={dialog !== "zero-note"} minLength={dialog === "zero-note" ? undefined : 5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={dialog === "deduction" ? "Wajib diisi, minimal 5 karakter" : dialog === "zero-note" ? "Contoh: cuti di luar tanggungan" : "Wajib diisi untuk audit payroll"} /></label>}
      <div className="modal-actions"><button disabled={busy} onClick={() => setDialog(null)}>Batal</button><button className={dialog === "remove" ? "reject-button" : "approve-button"} disabled={invalid} onClick={() => void submit()}>{busy ? "Memproses…" : dialog === "remove" ? "Keluarkan karyawan" : dialog === "override" ? "Simpan & Hitung Ulang" : removingDeduction ? "Hapus potongan" : "Simpan"}</button></div>
    </div></div>}
  </>;
}
