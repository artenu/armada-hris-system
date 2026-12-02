"use client";
import type { StandaloneProfile } from "../../../lib/api/apiClient.ts";
import type { Payslip } from "../types.ts";

const money = (value: unknown) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
const month = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });

export function PayslipDocument({ slip, employee, revealed, onReveal }: {
  slip: Payslip; employee: StandaloneProfile["employee"]; revealed: boolean; onReveal: () => void;
}) {
  const amount = (value: unknown) => revealed ? money(value) : "Rp x.xxx.xxx";
  const row = (label: string, value: unknown, deduction = false) => <div><span>{label}</span><b>{deduction ? `(${amount(value)})` : amount(value)}</b></div>;
  return <article className={`payslip-document standalone-payslip-document ${slip.status === "approved" ? "is-proforma" : "is-final"}`}>
    <header><div>{slip.payroll_group === "ARTHA" ? <b>{slip.company_name || "PT Artha Teknologi Nusantara"}</b> : <><b>ARMADA GROUP</b><span>Jl. Raya Perjuangan No. 11F Kebon Jeruk Jakarta Barat</span></>}</div><div className="payslip-title"><b>{slip.status === "approved" ? "PROFORMA SLIP GAJI" : "SLIP GAJI"}</b><span>{month(slip.period_end)}</span></div></header>
    {slip.status === "approved" && <div className="payslip-proforma-note">PROFORMA — Belum merupakan bukti pembayaran. Nominal masih dapat dikoreksi sebelum transfer.</div>}
    {!!slip.standard_work_days && (slip.payable_days || 0) < slip.standard_work_days && <div className="payslip-prorate"><b>PRORATA — Hari dibayar {slip.payable_days} dari {slip.standard_work_days} hari ({(((slip.payable_days || 0) / slip.standard_work_days) * 100).toFixed(1)}%)</b><span>Komponen tetap dihitung proporsional berdasarkan hari kerja yang dibayar.</span></div>}
    <div className="payslip-identity"><div><span>Nama karyawan</span><b>{employee?.full_name || "—"}</b></div><div><span>NIK</span><b>{employee?.employee_no || "—"}</b></div><div><span>Jabatan</span><b>{employee?.position || "—"}</b></div><div><span>No. rekening</span><b>{slip.bank_account_masked ? `${slip.bank_account_masked}${slip.bank_name ? ` (${slip.bank_name})` : ""}` : "—"}</b></div><div><span>Hari dibayar</span><b>{slip.payable_days ?? "—"} / {slip.standard_work_days ?? "—"} hari</b></div><div><span>Periode</span><b>{slip.period_start} – {slip.period_end}</b></div></div>
    <div className="payslip-breakdown"><section><h3>PENGHASILAN</h3>{row("Gaji Pokok", slip.base_salary)}{row("Uang Kerajinan", slip.attendance_allowance)}{row("Tunjangan (Pulsa/Transport/Jabatan)", slip.fixed_allowance)}{row("Uang Makan", slip.meal_allowance)}<footer><span>Total penghasilan</span><b>{amount(slip.gross_income)}</b></footer></section><section><h3>POTONGAN</h3>{row("Kasbon", slip.cash_advance, true)}{row("Potongan Absensi", slip.attendance_deduction, true)}{row("PPh 21", slip.pph21_amount, true)}{row("BPJS Kesehatan", slip.bpjs_health_amount, true)}{row("BPJS TK", slip.bpjs_employment_amount, true)}{row("Deposit", slip.deposit_amount, true)}{Number(slip.direct_deduction || 0) > 0 && row("Potongan Langsung", slip.direct_deduction, true)}<footer><span>Total potongan</span><b>({amount(slip.total_deduction)})</b></footer></section></div>
    {!!slip.maternity_leave_days && <div className="payslip-policy-note"><b>CUTI MELAHIRKAN — {slip.maternity_leave_days} hari dibayar</b><span>Gaji pokok dibayar {amount(slip.maternity_pay_amount)}; komponen hari kerja normal {amount(slip.regular_pay_amount)} ({slip.regular_pay_days || 0} hari).</span></div>}
    {Number(slip.direct_deduction || 0) > 0 && slip.direct_deduction_note && <div className="payslip-policy-note"><b>POTONGAN LANGSUNG — {amount(slip.direct_deduction)}</b><span>{slip.direct_deduction_note}</span></div>}
    {!!slip.loan_installment_no && <div className="payslip-policy-note loan"><b>KASBON — Cicilan {slip.loan_installment_no}/{slip.loan_total_installments}</b><span>Pokok {amount(slip.loan_principal)}; potongan periode ini {amount(slip.cash_advance)}; sisa setelah potongan {amount(slip.loan_balance_after)}.</span></div>}
    <div className="payslip-takehome"><span>GAJI DITERIMA (TAKE-HOME)</span><strong>{amount(slip.net_pay)}</strong><button type="button" className="outline-action no-print" onClick={onReveal}>{revealed ? "Sembunyikan" : "Tampilkan nominal"}</button></div>
    <div className="payslip-signatures"><div><span>Karyawan,</span><i /><b>{employee?.full_name || "—"}</b><small>{employee?.position || "—"}</small></div><div><span>HRD / Pimpinan,</span><i /><b>Supervisor HCGA</b><small>{slip.payroll_group === "ARTHA" ? slip.company_name || "PT Artha Teknologi Nusantara" : "ARMADA GROUP"}</small></div></div>
    <footer className="payslip-note">PPh 21 = Penghasilan Bruto × Tarif TER. Dokumen diterbitkan secara digital oleh ARMADA Single System.</footer>
  </article>;
}
