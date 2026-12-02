"use client";
import { useEffect, useRef, useState } from "react";
import { depositsApi, type DepositRefundCandidate, type DepositSuggestion, type FinancialLedgers, type FinancialTransaction, type LoanLedger } from "../api/deposits.ts";
import { LoanChangeDialog, loanLockReason } from "./LoanChangeDialog.tsx";
import { hcga } from "../../../lib/api/hcga.ts";
import { useFocusPolling } from "../../../hooks/useFocusPolling.ts";

const money = (value: unknown) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
const day = (value?: string | null) => value ? new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "—";
const LOAN_STATUS: Record<string, string> = { active: "Aktif", settled: "Lunas", cancelled: "Dibatalkan" };
const DEPOSIT_STATUS: Record<string, string> = { active: "Aktif", excluded: "Dikecualikan", refund_due: "Menunggu pengembalian", refunded: "Sudah dikembalikan" };
const DEPOSIT_TX: Record<string, string> = { opening_balance: "Saldo awal", contribution: "Setoran", refund: "Pengembalian", adjustment: "Penyesuaian" };
const INSTALLMENT_STATUS: Record<string, string> = { paid: "Dibayar", scheduled: "Terjadwal", pending: "Terjadwal", cancelled: "Dibatalkan", skipped: "Dilewati" };
// Deposit rows are ledger entries; loan rows are installments of the same response.
const txDate = (row: FinancialTransaction, loans: boolean) => loans ? day(row.paid_at || row.period_end) : day(row.transaction_date);
const txType = (row: FinancialTransaction, loans: boolean) => loans
  ? `Cicilan ke-${row.installment_no ?? "—"} · periode ${day(row.period_start)} – ${day(row.period_end)} · ${INSTALLMENT_STATUS[row.status || ""] ?? row.status ?? "—"}`
  : DEPOSIT_TX[row.transaction_type || ""] ?? row.transaction_type ?? "—";
const bankLine = (row: DepositRefundCandidate) => row.bank_account_no
  ? `${row.bank_name || "Bank"} ${row.bank_account_no}${row.bank_account_name ? ` a.n. ${row.bank_account_name}` : ""}`
  : "Rekening belum diisi di data karyawan";

export function DepositsWorkspace() {
  const [ledger, setLedger] = useState<FinancialLedgers | null>(null);
  const [suggestions, setSuggestions] = useState<DepositSuggestion[]>([]);
  const [refunds, setRefunds] = useState<{ ready: DepositRefundCandidate[]; pending_finance: DepositRefundCandidate[] }>({ ready: [], pending_finance: [] });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [section, setSection] = useState<"deposits" | "loans" | "refunds">("deposits");
  const [query, setQuery] = useState("");
  const [refundToConfirm, setRefundToConfirm] = useState<{ employee_id: string; full_name: string; balance: number } | null>(null);
  const [suggestionToApply, setSuggestionToApply] = useState<{ id: string; row: DepositSuggestion } | null>(null);
  const [loanChange, setLoanChange] = useState<{ loan: LoanLedger; mode: "edit" | "cancel" } | null>(null);
  const [employees, setEmployees] = useState<Array<{ id: string; employee_no: string; full_name: string }>>([]);
  const [loan, setLoan] = useState({ employee_id: "", principal_amount: "", repayment_type: "installment", installment_count: "5", start_period: "", note: "" });
  const [account, setAccount] = useState({ employee_id: "", amount_per_period: "", status: "active", start_period: "", note: "" });
  // The server divides the principal by the number of installments (create_employee_loan);
  // the form shows that amount instead of asking for a nominal it would ignore.
  const singleLoan = loan.repayment_type === "single";
  const loanCount = singleLoan ? 1 : Math.max(1, Math.floor(Number(loan.installment_count) || 0));
  const loanInstallment = Number(loan.principal_amount) > 0 ? Math.round((Number(loan.principal_amount) / loanCount) * 100) / 100 : 0;
  async function reload() {
    setLoading(true);
    const [a, b, c, d] = await Promise.all([depositsApi.ledgers(), depositsApi.suggestions(), depositsApi.refundCandidates(), hcga.employeeOptions()]);
    if (a.error || b.error || c.error) { setMessage(a.error?.message || b.error?.message || c.error?.message || "Data belum tersedia."); setLoading(false); return; }
    setLedger(a.data); setSuggestions(b.data || []); setRefunds(c.data || { ready: [], pending_finance: [] });
    setEmployees((d.data?.items || []) as typeof employees);
    setLoading(false);
  }
  useEffect(() => { void reload(); }, []);
  // Feedback renders above the tabs while the forms sit below the fold.
  const feedbackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = feedbackRef.current?.getBoundingClientRect();
    if (message && box && (box.top < 0 || box.bottom > window.innerHeight)) feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [message]);
  // The create form sits below the fold; switching tabs alone looked like a no-op.
  function openLoanForm() {
    setSection("loans");
    window.setTimeout(() => {
      const form = document.getElementById("deposits-loan-form");
      form?.scrollIntoView({ behavior: "smooth", block: "center" });
      form?.querySelector<HTMLElement>("select, input")?.focus({ preventScroll: true });
    }, 0);
  }
  useFocusPolling(async () => { if (!busy) await reload(); });
  async function perform(action: () => Promise<{ error: { message: string } | null }>, success: string) {
    setBusy(true); setMessage(""); try { const result = await action(); if (result.error) { setMessage(result.error.message); return false; } setMessage(success); await reload(); return true; } finally { setBusy(false); }
  }
  const matches = (row: { employee_no?: string; full_name?: string }) => `${row.employee_no || ""} ${row.full_name || ""}`.toLocaleLowerCase("id-ID").includes(query.toLocaleLowerCase("id-ID"));
  const loansView = section === "loans";
  const history = (loansView ? ledger?.loan_transactions : ledger?.deposit_transactions) ?? [];
  return <div className="payroll-page"><div className="employee-titlebar"><div><p className="eyebrow">KONTROL POTONGAN KARYAWAN</p><h1>Kasbon &amp; Saldo Deposit</h1><p>Kasbon dicatat satu kali di master ini; payroll hanya mengambil cicilan periode yang sah.</p></div><div className="title-actions"><button type="button" className="outline-action" disabled={loading || busy} onClick={() => void reload()}>Perbarui laporan</button><button type="button" className="primary-action" onClick={openLoanForm}>+ Tambah Kasbon</button></div></div>
    {message && <div ref={feedbackRef} className="request-feedback" role="status">{message}</div>}
    <div className="payroll-rule-highlight"><span>SALDO DEPOSIT</span><strong>{loading ? "Memuat…" : ledger ? money(ledger.deposit_total) : "—"}</strong><p>Saldo dan angsuran mengikuti catatan keuangan yang berlaku.</p></div>
    <div className="payroll-tabs" role="tablist" aria-label="Kasbon dan deposit"><button type="button" role="tab" aria-selected={section === "deposits"} className={section === "deposits" ? "active" : ""} onClick={() => setSection("deposits")}>Deposit</button><button type="button" role="tab" aria-selected={section === "loans"} className={section === "loans" ? "active" : ""} onClick={() => setSection("loans")}>Kasbon</button><button type="button" role="tab" aria-selected={section === "refunds"} className={section === "refunds" ? "active" : ""} onClick={() => setSection("refunds")}>Pengembalian</button></div>
    <label className="payroll-search">Cari karyawan<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nama atau nomor karyawan" /></label>
    {section === "deposits" && <section className="standalone-v17-panel"><h2>Akun deposit</h2><div className="payroll-table-scroll"><table><thead><tr><th>Karyawan</th><th>Status</th><th>Setoran per periode</th><th>Saldo</th></tr></thead><tbody>{ledger?.deposits.filter(matches).map((row, i) => <tr key={i}><td>{row.employee_no} · {row.full_name}</td><td><span className={`status-pill ${row.status}`}>{DEPOSIT_STATUS[row.status] ?? row.status}</span></td><td>{money(row.amount_per_period)}</td><td>{money(row.balance)}</td></tr>)}</tbody></table></div>{!loading && ledger?.deposits.filter(matches).length === 0 && <p>Tidak ada akun deposit untuk filter ini.</p>}
      <h3>Atur akun deposit</h3><form className="payroll-adjustment" onSubmit={(e) => { e.preventDefault(); void perform(() => depositsApi.setAccount({ p_employee_id: account.employee_id, p_amount_per_period: Number(account.amount_per_period), p_status: account.status, p_start_period: account.start_period || null, p_note: account.note || null }), "Akun deposit tersimpan."); }}><select required value={account.employee_id} onChange={(e) => setAccount({ ...account, employee_id: e.target.value })}><option value="">Pilih karyawan</option>{employees.map((x) => <option key={x.id} value={x.id}>{x.employee_no} · {x.full_name}</option>)}</select><input required type="number" min="0" placeholder="Setoran per periode" value={account.amount_per_period} onChange={(e) => setAccount({ ...account, amount_per_period: e.target.value })} /><select value={account.status} onChange={(e) => setAccount({ ...account, status: e.target.value })}><option value="active">Aktif</option><option value="excluded">Dikecualikan</option></select><input type="date" aria-label="Mulai setor periode" title="Mulai setor periode" value={account.start_period} onChange={(e) => setAccount({ ...account, start_period: e.target.value })} /><input placeholder="Catatan" value={account.note} onChange={(e) => setAccount({ ...account, note: e.target.value })} /><button disabled={busy}>Simpan</button></form>
    </section>}
    {section === "loans" && <section className="standalone-v17-panel"><h2>Daftar kasbon</h2><div className="payroll-table-scroll"><table><thead><tr><th>Referensi</th><th>Karyawan</th><th>Status</th><th>Pokok</th><th>Angsuran</th><th>Sisa</th><th>Aksi</th></tr></thead><tbody>{ledger?.loans.filter(matches).map((row, i) => { const locked = loanLockReason(row); return <tr key={row.id || i}><td>{row.reference_no}</td><td>{row.employee_no} · {row.full_name}</td><td><span className={`status-pill ${row.status || ""}`}>{LOAN_STATUS[row.status || ""] || row.status || "—"}</span></td><td>{money(row.principal_amount)}</td><td>{row.repayment_type === "single" ? "Sekali bayar" : `${row.paid_installments ?? 0}/${row.total_installments ?? row.installment_count ?? "—"} × ${money(row.installment_amount)}`}</td><td>{row.status === "cancelled" ? "—" : money(row.balance)}</td><td><div className="payroll-row-actions"><button type="button" className="outline-action" disabled={busy || !!locked} title={locked || "Ubah pokok, angsuran, atau periode mulai"} onClick={() => setLoanChange({ loan: row, mode: "edit" })}>Ubah</button><button type="button" className="reject-button" disabled={busy || !!locked} title={locked || "Batalkan kasbon dan cicilan yang belum dibayar"} onClick={() => setLoanChange({ loan: row, mode: "cancel" })}>Batalkan</button></div></td></tr>; })}</tbody></table></div>
      <h3>Buat kasbon</h3><form id="deposits-loan-form" className="payroll-adjustment" onSubmit={(e) => { e.preventDefault(); void perform(() => depositsApi.createLoan({ p_employee_id: loan.employee_id, p_principal_amount: Number(loan.principal_amount), p_repayment_type: loan.repayment_type, p_installment_count: loanCount, p_installment_amount: loanInstallment, p_start_period: loan.start_period, p_note: loan.note }), "Kasbon tersimpan."); }}><select required value={loan.employee_id} onChange={(e) => setLoan({ ...loan, employee_id: e.target.value })}><option value="">Pilih karyawan</option>{employees.map((x) => <option key={x.id} value={x.id}>{x.employee_no} · {x.full_name}</option>)}</select><input required type="number" min="1" placeholder="Pokok kasbon" value={loan.principal_amount} onChange={(e) => setLoan({ ...loan, principal_amount: e.target.value })} /><select value={loan.repayment_type} onChange={(e) => setLoan({ ...loan, repayment_type: e.target.value })}><option value="installment">Angsuran</option><option value="single">Sekali bayar</option></select>{!singleLoan && <input required type="number" min="1" step="1" placeholder="Jumlah angsuran" aria-label="Jumlah angsuran" value={loan.installment_count} onChange={(e) => setLoan({ ...loan, installment_count: e.target.value })} />}<input required type="date" aria-label="Mulai potong periode" title="Mulai potong periode" value={loan.start_period} onChange={(e) => setLoan({ ...loan, start_period: e.target.value })} /><input placeholder="Catatan" value={loan.note} onChange={(e) => setLoan({ ...loan, note: e.target.value })} /><button disabled={busy}>Simpan kasbon</button>
        <p className="deposits-loan-preview" aria-live="polite">{loanInstallment > 0 ? (singleLoan ? `Dipotong sekali sebesar ${money(loanInstallment)} pada periode mulai.` : `Dipotong ${loanCount} kali × ${money(loanInstallment)} (pokok ÷ jumlah angsuran).`) : "Nominal angsuran dihitung otomatis dari pokok ÷ jumlah angsuran."}</p></form>
    </section>}
    {section !== "refunds" && <section className="standalone-v17-panel"><h2>Riwayat {loansView ? "kasbon" : "deposit"}</h2><div className="payroll-table-scroll"><table><thead><tr><th>Tanggal</th><th>Karyawan</th><th>{loansView ? "Cicilan" : "Jenis transaksi"}</th><th>Nominal</th></tr></thead><tbody>{history.filter(matches).map((row, i) => <tr key={i}><td>{txDate(row, loansView)}</td><td>{row.employee_no} · {row.full_name}</td><td>{txType(row, loansView)}</td><td>{money(row.amount)}</td></tr>)}</tbody></table></div>{!history.length && <p>Belum ada transaksi.</p>}</section>}
    {section === "deposits" && <section className="standalone-v17-panel"><h2>Saran hitung ulang deposit</h2>{suggestions.filter((s) => matches({ employee_no: String(s.employee_no || ""), full_name: String(s.full_name || "") })).map((s, i) => { const id = employees.find((x) => x.employee_no === s.employee_no)?.id; return <div key={i} className="payroll-period-option"><span>{String(s.full_name || s.employee_no || "Karyawan")} · saldo {money(s.current_balance)} → seharusnya {money(s.expected_balance)}<small>{`Selisih ${Number(s.delta || 0) > 0 ? "+" : ""}${money(s.delta).replace("Rp -", "−Rp ")} · ${s.computed_periods ?? "—"} periode sejak tanggal masuk ${day(s.join_date)}`}</small></span><button disabled={busy || !id} onClick={() => id && setSuggestionToApply({ id, row: s })}>Terapkan</button></div>; })}{!suggestions.length && <p>Tidak ada penyesuaian yang disarankan.</p>}</section>}
    {section === "refunds" && <section className="standalone-v17-panel"><h2>Pengembalian deposit karyawan nonaktif</h2>{refunds.ready.filter(matches).map((r) => <div key={r.employee_id} className="payroll-period-option"><span>{r.full_name} · {money(r.balance)}<small>{`Nonaktif ${day(r.inactive_date)} · ${bankLine(r)}`}</small></span><button disabled={busy || !r.employee_id} onClick={() => void perform(() => depositsApi.requestRefund({ p_employee_id: r.employee_id }), "Pengajuan pengembalian tersimpan.")}>Ajukan pencairan</button></div>)}{refunds.pending_finance.filter(matches).map((r) => <div key={r.employee_id} className="payroll-period-option"><span>{r.full_name} · {money(r.balance)} · Menunggu transfer<small>{bankLine(r)}</small></span><button disabled={busy || !r.employee_id} onClick={() => r.employee_id && setRefundToConfirm({ employee_id: r.employee_id, full_name: r.full_name, balance: r.balance })}>Tandai dibayar</button></div>)}{!refunds.ready.length && !refunds.pending_finance.length && <p>Belum ada pengembalian yang menunggu tindakan.</p>}</section>}
    {loanChange && <LoanChangeDialog loan={loanChange.loan} mode={loanChange.mode} onClose={() => setLoanChange(null)} onDone={(text) => { setLoanChange(null); setMessage(text); void reload(); }} />}
    {suggestionToApply && <div className="modal-backdrop" onMouseDown={() => { if (!busy) setSuggestionToApply(null); }}><div className="employee-modal" role="dialog" aria-modal="true" aria-label="Terapkan hitung ulang deposit" onMouseDown={(event) => event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">HITUNG ULANG DEPOSIT</p><h2>{suggestionToApply.row.full_name}</h2></div><button type="button" aria-label="Tutup" disabled={busy} onClick={() => setSuggestionToApply(null)}>×</button></div><p>{`Saldo sekarang ${money(suggestionToApply.row.current_balance)} akan disesuaikan menjadi ${money(suggestionToApply.row.expected_balance)}.`}</p><p>{`Sistem mencatat satu transaksi penyesuaian sebesar ${money(suggestionToApply.row.delta).replace("Rp -", "−Rp ")}, berdasarkan ${suggestionToApply.row.computed_periods ?? "—"} periode sejak tanggal masuk ${day(suggestionToApply.row.join_date)}. Pastikan tanggal masuk karyawan sudah benar.`}</p><div className="modal-actions"><button type="button" disabled={busy} onClick={() => setSuggestionToApply(null)}>Batal</button><button type="button" className="approve-button" disabled={busy} onClick={() => { const target = suggestionToApply; void perform(() => depositsApi.recalculate({ p_employee_id: target.id, p_dry_run: false }), "Saldo deposit disesuaikan.").then((ok) => { if (ok) setSuggestionToApply(null); }); }}>Terapkan penyesuaian</button></div></div></div>}
    {refundToConfirm && <div className="modal-backdrop" onMouseDown={() => setRefundToConfirm(null)}><div className="employee-modal" role="dialog" aria-modal="true" aria-label="Konfirmasi pembayaran deposit" onMouseDown={(event) => event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">PENGEMBALIAN DEPOSIT</p><h2>Konfirmasi pembayaran</h2></div><button type="button" aria-label="Tutup" onClick={() => setRefundToConfirm(null)}>×</button></div><p>{refundToConfirm.full_name} · {money(refundToConfirm.balance)}</p><p>Pastikan transfer telah dilakukan sebelum menandai pengembalian sebagai dibayar.</p>{message && <div className="request-feedback" role="alert">{message}</div>}<div className="modal-actions"><button type="button" onClick={() => setRefundToConfirm(null)}>Batal</button><button type="button" disabled={busy} onClick={() => { void perform(() => depositsApi.confirmRefund({ p_employee_id: refundToConfirm.employee_id }), "Pengembalian ditandai sudah dibayar.").then((ok) => { if (ok) setRefundToConfirm(null); }); }}>Tandai dibayar</button></div></div></div>}
  </div>;
}
