"use client";
import { useState } from "react";
import { depositsApi, type LoanChangeResult, type LoanLedger } from "../api/deposits.ts";

const money = (value: unknown) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;

// Why a loan cannot be changed; null when edit/cancel is allowed (same rules as the SQL).
export function loanLockReason(loan: LoanLedger): string | null {
  if (!loan.id) return "Data kasbon belum lengkap";
  if (loan.status && loan.status !== "active") return "Hanya kasbon aktif yang dapat diubah atau dibatalkan";
  if (Number(loan.paid_installments || 0) > 0) return "Sudah ada cicilan terbayar; kasbon tidak dapat diubah atau dibatalkan";
  return null;
}

function affectedText(result: LoanChangeResult | null) {
  const runs = result?.affected_runs || [];
  if (!runs.length) return "";
  return ` Cicilan terjadwal ada pada payroll ${runs.map((r) => `${r.period_start} – ${r.period_end} (${r.status})`).join(", ")}; hitung ulang payroll tersebut.`;
}

export function LoanChangeDialog({ loan, mode, onClose, onDone }: {
  loan: LoanLedger; mode: "edit" | "cancel"; onClose: () => void; onDone: (message: string) => void;
}) {
  const [form, setForm] = useState({
    principal_amount: String(loan.principal_amount ?? ""),
    repayment_type: loan.repayment_type || "installment",
    installment_count: String(loan.installment_count ?? loan.total_installments ?? 1),
    installment_amount: String(loan.installment_amount ?? ""),
    start_period: String(loan.start_period || "").slice(0, 10),
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const single = form.repayment_type === "single";
  const invalid = busy || form.note.trim().length < 5 || (mode === "edit" && (Number(form.principal_amount) <= 0 || !form.start_period || (!single && Number(form.installment_count) < 1)));
  async function submit() {
    if (invalid || !loan.id) return;
    setBusy(true); setError("");
    const result = mode === "edit"
      ? await depositsApi.updateLoan({ p_loan_id: loan.id, p_principal_amount: Number(form.principal_amount), p_repayment_type: form.repayment_type,
          p_installment_count: single ? 1 : Number(form.installment_count), p_installment_amount: single ? 0 : Number(form.installment_amount || 0),
          p_start_period: form.start_period, p_note: form.note.trim() })
      : await depositsApi.cancelLoan({ p_loan_id: loan.id, p_reason: form.note.trim() });
    setBusy(false);
    if (result.error) { setError(result.error.message); return; }
    onDone(`Kasbon ${loan.reference_no} ${mode === "edit" ? "diperbarui" : "dibatalkan"}.${affectedText(result.data)}`);
  }
  return <div className="modal-backdrop" onMouseDown={() => { if (!busy) onClose(); }}>
    <div className="employee-modal payroll-action-dialog" role="dialog" aria-modal="true" aria-label={mode === "edit" ? "Ubah kasbon" : "Batalkan kasbon"} onMouseDown={(e) => e.stopPropagation()}>
      <div className="modal-heading"><div><p className="eyebrow">{mode === "edit" ? "UBAH KASBON" : "BATALKAN KASBON"}</p><h2>{loan.reference_no}</h2><small>{loan.employee_no} · {loan.full_name} · Pokok {money(loan.principal_amount)}</small></div><button type="button" disabled={busy} onClick={onClose} aria-label="Tutup">×</button></div>
      {mode === "edit" ? <>
        <p>Perubahan berlaku untuk cicilan yang belum dibayar. Payroll yang sudah memuat cicilan kasbon ini perlu dihitung ulang.</p>
        <div className="override-grid">
          <label>Pokok kasbon<input type="number" min="1" value={form.principal_amount} onChange={(e) => setForm({ ...form, principal_amount: e.target.value })} /></label>
          <label>Jenis pembayaran<select value={form.repayment_type} onChange={(e) => setForm({ ...form, repayment_type: e.target.value as "single" | "installment" })}><option value="installment">Angsuran</option><option value="single">Sekali bayar</option></select></label>
          {!single && <label>Jumlah angsuran<input type="number" min="1" value={form.installment_count} onChange={(e) => setForm({ ...form, installment_count: e.target.value })} /></label>}
          {!single && <label>Nominal angsuran<input type="number" min="0" placeholder="Kosong = pokok ÷ jumlah angsuran" value={form.installment_amount} onChange={(e) => setForm({ ...form, installment_amount: e.target.value })} /></label>}
          <label>Mulai potong periode<input type="date" value={form.start_period} onChange={(e) => setForm({ ...form, start_period: e.target.value })} /></label>
        </div>
      </> : <p>Cicilan yang belum dibayar ikut dibatalkan dan tidak lagi dipotong dari payroll. Tindakan ini tidak dapat dibatalkan.</p>}
      <label>{mode === "edit" ? "Alasan perubahan" : "Alasan pembatalan"}<textarea required minLength={5} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Wajib diisi, minimal 5 karakter" /></label>
      {error && <div className="request-feedback" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Batal</button><button type="button" className={mode === "cancel" ? "reject-button" : "approve-button"} disabled={invalid} onClick={() => void submit()}>{busy ? "Memproses…" : mode === "edit" ? "Simpan perubahan" : "Batalkan kasbon"}</button></div>
    </div>
  </div>;
}
