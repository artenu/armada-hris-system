"use client";
import { useEffect, useState } from "react";
import { payrollApi } from "../api/payroll.ts";
import { usePayrollWorkspace } from "../hooks/usePayrollWorkspace.ts";
import { PAYROLL_GROUP_LABEL, payrollGroupOf, type PayrollDirectDeduction, type PayrollGroup, type PayrollOption, type PayrollRun } from "../types.ts";
import { CompensationEditor } from "./CompensationEditor.tsx";
import { PayrollPolicyEditor } from "./PayrollPolicyEditor.tsx";
import { AccountabilityReport } from "./AccountabilityReport.tsx";
import { PayrollPeriodOverview } from "./PayrollPeriodOverview.tsx";
import { PayrollPinDialog } from "./PayrollPinDialog.tsx";
import { PayrollPeriodActions } from "./PayrollPeriodActions.tsx";
import { PayrollEmployeeActions } from "./PayrollEmployeeActions.tsx";
import { payrollStatusLabel, payrollStepLabel } from "./periodActionRules.ts";
import { PayrollReportGrants } from "./PayrollReportGrants.tsx";

const money = (value: unknown) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
const period = (row: { period_start: string; period_end: string }) => `${row.period_start} – ${row.period_end}`;

// Calculated value comes from the result row; the saved value (payroll_direct_deductions)
// reaches the result only on the next calculation, so a difference is flagged.
function DirectDeductionCell({ calculated, calculatedNote, saved, editable }: { calculated?: number; calculatedNote?: string | null; saved?: PayrollDirectDeduction; editable: boolean }) {
  const value = Number(calculated || 0);
  const stale = editable && Number(saved?.amount || 0) !== value;
  const note = stale ? null : calculatedNote;
  return <span className="payroll-direct-deduction" title={calculatedNote || saved?.note || undefined}>{money(value)}
    {stale && <small className="is-stale">Tersimpan {money(saved?.amount || 0)} · hitung ulang</small>}
    {note && <small>{note}</small>}</span>;
}

export function PayrollWorkspace() {
  const { workspace, selectedRun, detail, busy, message, setMessage, reload, selectRun, mutate, group, changeGroup } = usePayrollWorkspace();
  const [section, setSection] = useState<"payroll" | "tax" | "bpjs">("payroll");
  const [employeeQuery, setEmployeeQuery] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [taxRows, setTaxRows] = useState<Array<Record<string, unknown>>>([]);
  const [roster, setRoster] = useState<Array<{ employee_id: string; employee_no: string; full_name: string; included?: boolean }>>([]);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [adjustment, setAdjustment] = useState({ employee_id: "", type: "arrears", description: "", amount: "" });
  const [policyChoices, setPolicyChoices] = useState<Record<string, Record<string, boolean>>>({});
  const [reopenReason, setReopenReason] = useState("");
  const [reopenModal, setReopenModal] = useState(false);
  const [pinModal, setPinModal] = useState(false);
  const [paymentRow, setPaymentRow] = useState<{ id: string; employee_no: string; name: string } | null>(null);
  const [payment, setPayment] = useState({ approved: true, manual_net: "", note: "" });
  useEffect(() => { setPolicyChoices(Object.fromEntries((detail?.details || []).map((r) => [r.id, { pph_deducted: true, lateness_deducted: true, bpjs_health_deducted: true, bpjs_employment_deducted: true, deposit_deducted: true }]))); }, [selectedRun, detail?.details.length]);
  const groups: PayrollGroup[] = workspace?.payroll_groups?.length ? workspace.payroll_groups : ["ARMADA"];
  const multiGroup = groups.length > 1;
  const runs = (workspace?.runs || []).filter((row) => payrollGroupOf(row) === group);
  const creationOptions = (workspace?.creation_options || []).filter((option) => payrollGroupOf(option) === group);
  const pendingDeductions = new Map((detail?.direct_deductions || []).map((item) => [item.employee_id, item]));
  const noteEditable = !["paid", "cancelled"].includes(detail?.run.status || "");
  const grouped = new Map<string, PayrollRun>();
  for (const row of runs) {
    const old = grouped.get(row.payroll_run_id);
    if (old) { old.employee_count += Number(row.employee_count); old.gross_income += Number(row.gross_income); old.pph21_total += Number(row.pph21_total); old.net_pay_total += Number(row.net_pay_total); }
    else grouped.set(row.payroll_run_id, { ...row, employee_count: Number(row.employee_count), gross_income: Number(row.gross_income), pph21_total: Number(row.pph21_total), net_pay_total: Number(row.net_pay_total) });
  }
  const selected = grouped.get(selectedRun);
  const runStatus = detail?.run.status || selected?.status || "";
  const editable = ["draft", "revision"].includes(runStatus);
  const reviewing = editable && detail?.run.workflow_step === "reviewing";
  const companies = [...new Set((detail?.details || []).map((row) => row.company).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id-ID"));
  const visibleDetails = (detail?.details || []).filter((row) => {
    const nameMatches = `${row.employee_no} ${row.full_name}`.toLocaleLowerCase("id-ID").includes(employeeQuery.toLocaleLowerCase("id-ID"));
    return nameMatches && (!companyFilter || row.company === companyFilter);
  });
  async function create(option: PayrollOption) {
    if (!option.available || busy) return;
    const result = await payrollApi.create({ p_start: option.start_date, p_end: option.end_date, p_group: payrollGroupOf(option) });
    if (result.error) setMessage(result.error.message);
    else { setMessage(`Payroll ${PAYROLL_GROUP_LABEL[payrollGroupOf(option)]} periode baru dibuat.`); await reload(result.data?.target_run_id || result.data?.payroll_run_id || result.data?.run_id); }
  }
  async function loadRoster() {
    const result = await payrollApi.rosterPreview({ p_run_id: selectedRun });
    if (result.error) { setMessage(result.error.message); return; }
    const value = result.data as { rows?: typeof roster; candidates?: typeof roster } | typeof roster | null;
    const rows = Array.isArray(value) ? value : value?.rows || value?.candidates || [];
    setRoster(rows); setChecked(Object.fromEntries(rows.map((r) => [r.employee_id, (r as typeof r & { current_in_roster?: boolean; eligible?: boolean }).current_in_roster || (r as typeof r & { eligible?: boolean }).eligible || false])));
  }
  async function loadTax() {
    setSection("tax");
    if (!selectedRun) return;
    const result = await payrollApi.tax({ p_run_id: selectedRun });
    if (result.error) setMessage(result.error.message);
    else setTaxRows(result.data?.rows || []);
  }
  return <div className="payroll-page">
    <div className="employee-titlebar"><div><p className="eyebrow">PAYROLL &amp; PAJAK · PROSES TERPANDU</p><h1>Pusat Proses Payroll</h1><p>Mulai payroll baru dari satu tombol, kemudian ikuti tahap aktif secara berurutan sampai pembayaran.</p></div><div className="title-actions"><button type="button" className="outline-action" onClick={() => setPinModal(true)}>Ubah PIN Payroll</button></div></div>
    {message && <div className="request-feedback" role="status">{message}</div>}
    {multiGroup && <div className="payroll-group-switch" role="tablist" aria-label="Grup payroll"><span>Grup payroll</span>{groups.map((item) => <button key={item} type="button" role="tab" aria-selected={group === item} className={group === item ? "active" : ""} disabled={busy} onClick={() => void changeGroup(item)}>{PAYROLL_GROUP_LABEL[item]}</button>)}<small>Payroll tiap grup dibuat, dihitung, dan dibayar terpisah.</small></div>}
    <div className="payroll-rule-highlight"><span>ALUR PAYROLL</span><strong>Periode → roster → perhitungan → validasi → pembayaran</strong><p>Rumus gaji, PPh21, dan BPJS dijalankan oleh PostgreSQL.</p></div>
    <div className="payroll-settings-grid">
      <section className="standalone-v17-panel"><h2>Periode payroll{multiGroup && <span className="payroll-group-badge">{PAYROLL_GROUP_LABEL[group]}</span>}</h2>
        <select aria-label="Pilih periode payroll" value={selectedRun} onChange={(e) => void selectRun(e.target.value)}>
          <option value="">Pilih periode</option>{[...grouped.values()].map((run) => <option key={run.payroll_run_id} value={run.payroll_run_id}>{period(run)} · {payrollStatusLabel(run.status)}</option>)}
        </select>
        {selected && <p>{selected.employee_count} karyawan · Bruto {money(selected.gross_income)} · PPh21 {money(selected.pph21_total)} · Netto {money(selected.net_pay_total)}</p>}
        <button type="button" className="outline-action" onClick={() => void reload(selectedRun)}>Muat ulang</button>
      </section>
      <section className="standalone-v17-panel"><h2>Buat payroll{multiGroup && <span className="payroll-group-badge">{PAYROLL_GROUP_LABEL[group]}</span>}</h2>
        {creationOptions.map((option) => <div key={`${payrollGroupOf(option)}-${option.start_date}`} className="payroll-period-option"><span>{option.label}<small>{option.reason}</small></span><button type="button" disabled={!option.available || busy} onClick={() => void create(option)}>Buat</button></div>)}
        {!creationOptions.length && <p>Belum ada periode absensi yang siap dibuat.</p>}
      </section>
    </div>
    <PayrollPeriodOverview run={selected} />
    {selected && <PayrollPeriodActions run={selected} step={detail?.run.workflow_step} busy={busy} mutate={mutate} reload={reload} setMessage={setMessage} />}
    <PayrollPolicyEditor policy={workspace?.policy || null} onSaved={() => void reload(selectedRun)} />
    <PayrollReportGrants />
    {selectedRun && <>
      <div className="payroll-tabs"><button className={section === "payroll" ? "active" : ""} onClick={() => setSection("payroll")}>Rincian payroll</button><button className={section === "tax" ? "active" : ""} onClick={() => void loadTax()}>PPh21</button><button className={section === "bpjs" ? "active" : ""} onClick={() => setSection("bpjs")}>BPJS</button></div>
      {section === "payroll" && <>
        <section className="standalone-v17-panel"><h2>Langkah kerja</h2><p>Status: <b>{payrollStatusLabel(detail?.run.status || selected?.status)}</b> · Tahap: {payrollStepLabel(detail?.run.workflow_step)}</p>
          <div className="payroll-actions">
            {editable && <><button disabled={busy} onClick={() => void mutate(() => payrollApi.savePolicyChoices({ p_run_id: selectedRun, p_choices: detail?.details.map((r) => ({ result_id: r.id, ...policyChoices[r.id] })) || [] }), "Kebijakan potongan periode tersimpan.")}>Tetapkan potongan</button><button disabled={busy} onClick={() => void loadRoster()}>Tinjau roster</button><button disabled={busy} onClick={() => void mutate(() => payrollApi.prepareInactive({ p_run_id: selectedRun }), "Pengecualian karyawan nonaktif disiapkan.")}>Siapkan nonaktif</button><button disabled={busy} onClick={() => void mutate(() => payrollApi.calculate({ p_run_id: selectedRun }), "Perhitungan selesai.")}>Hitung payroll</button><button disabled={busy} onClick={() => void mutate(() => payrollApi.recalculateBpjs({ p_run_id: selectedRun }), "BPJS dihitung ulang.")}>Hitung ulang BPJS</button></>}
            {reviewing && <><button disabled={busy} onClick={() => void mutate(() => payrollApi.validationChoices({ p_run_id: selectedRun, p_choices: detail?.details.map((r) => ({ result_id: r.id, ...policyChoices[r.id] })) || [] }), "Pilihan validasi diterapkan.")}>Terapkan pilihan validasi</button><button disabled={busy} onClick={() => void mutate(() => payrollApi.validate({ p_run_id: selectedRun }), "Payroll divalidasi.")}>Validasi</button></>}
            {runStatus === "calculated" && <button disabled={busy} onClick={() => void mutate(() => payrollApi.status({ p_run_id: selectedRun, p_status: "approved" }), "Payroll disetujui.")}>Setujui</button>}
            {runStatus === "approved" && <button disabled={busy} onClick={() => void mutate(() => payrollApi.status({ p_run_id: selectedRun, p_status: "paid" }), "Payroll dibayar.")}>Tandai dibayar</button>}
            {["approved", "paid"].includes(runStatus) && <button disabled={busy} onClick={() => setReopenModal(true)}>Buka revisi</button>}
          </div>
        </section>
        <section className="standalone-v17-panel"><h2>Pilihan PPh, BPJS, dan potongan</h2><div className="payroll-policy-choice-list">{detail?.details.map((r) => <div key={r.id}><strong>NIK {r.employee_no} · {r.full_name}</strong>{([ ["pph_deducted","PPh21"], ["lateness_deducted","Keterlambatan"], ["bpjs_health_deducted","BPJS Kesehatan"], ["bpjs_employment_deducted","BPJS Ketenagakerjaan"], ["deposit_deducted","Deposit"] ] as const).map(([key,label]) => <label key={key}><input type="checkbox" disabled={!editable} checked={policyChoices[r.id]?.[key] ?? true} onChange={(e) => setPolicyChoices({ ...policyChoices, [r.id]: { ...policyChoices[r.id], [key]: e.target.checked } })} />{label}</label>)}</div>)}</div></section>
        {editable && roster.length > 0 && <section className="standalone-v17-panel"><h2>Roster periode</h2><div className="payroll-roster">{roster.map((row) => <label key={row.employee_id}><input type="checkbox" checked={checked[row.employee_id] || false} onChange={(e) => setChecked({ ...checked, [row.employee_id]: e.target.checked })} /> NIK {row.employee_no} · {row.full_name}</label>)}</div><button disabled={busy} onClick={() => void mutate(() => payrollApi.applyRoster({ p_run_id: selectedRun, p_included_employee_ids: roster.filter((r) => checked[r.employee_id]).map((r) => r.employee_id) }), "Roster disimpan.")}>Simpan roster</button><button disabled={busy} onClick={() => void mutate(() => payrollApi.markRosterChecked({ p_run_id: selectedRun }), "Roster ditandai sudah diperiksa.")}>Roster sudah diperiksa</button></section>}
        {editable && <section className="standalone-v17-panel"><h2>Penyesuaian pendapatan</h2><form className="payroll-adjustment" onSubmit={(e) => { e.preventDefault(); void mutate(() => payrollApi.adjustment({ p_run_id: selectedRun, p_employee_id: adjustment.employee_id, p_type: adjustment.type, p_description: adjustment.description, p_amount: Number(adjustment.amount) }), "Penyesuaian tersimpan."); }}><select required value={adjustment.employee_id} onChange={(e) => setAdjustment({ ...adjustment, employee_id: e.target.value })}><option value="">Pilih karyawan</option>{detail?.details.map((r) => <option key={r.id} value={r.employee_id}>{r.employee_no} · {r.full_name}</option>)}</select><select value={adjustment.type} onChange={(e) => setAdjustment({ ...adjustment, type: e.target.value })}><option value="arrears">Rapel</option><option value="allowance">Tunjangan</option><option value="deduction">Potongan</option></select><input required placeholder="Alasan penyesuaian" value={adjustment.description} onChange={(e) => setAdjustment({ ...adjustment, description: e.target.value })} /><input required type="number" min="0" placeholder="Nominal" value={adjustment.amount} onChange={(e) => setAdjustment({ ...adjustment, amount: e.target.value })} /><button disabled={busy}>Simpan</button></form></section>}
        <section className="standalone-v17-panel"><div className="payroll-table-heading"><div><h2>Rincian karyawan</h2><p>{visibleDetails.length} dari {detail?.details.length || 0} karyawan</p></div><div className="payroll-report-filters"><label>Cari karyawan<input type="search" value={employeeQuery} onChange={(event) => setEmployeeQuery(event.target.value)} placeholder="Nama atau NIK" /></label><label>Entitas<select value={companyFilter} onChange={(event) => setCompanyFilter(event.target.value)}><option value="">Semua entitas</option>{companies.map((company) => <option key={company} value={company}>{company}</option>)}</select></label></div></div><div className="payroll-table-scroll"><table><thead><tr><th>NIK</th><th>Karyawan</th><th>Entitas</th><th>Bruto</th><th>Potongan</th><th>PPh21</th><th>BPJS Kesehatan</th><th>BPJS TK</th><th>Deposit</th><th>Kasbon</th><th>Potongan langsung</th><th>Netto</th><th>Review</th></tr></thead><tbody>{visibleDetails.map((row) => <tr key={row.id}><td>{row.employee_no || "—"}</td><td>{row.full_name}</td><td>{row.company}</td><td>{money(row.gross_income)}</td><td>{money(row.total_deduction)}</td><td>{money(row.pph21_amount)}</td><td>{money(row.bpjs_health_amount)}</td><td>{money(row.bpjs_employment_amount)}</td><td>{money(row.deposit_amount)}</td><td>{money(row.cash_advance)}</td><td><DirectDeductionCell calculated={row.direct_deduction} calculatedNote={row.direct_deduction_note} saved={pendingDeductions.get(row.employee_id)} editable={editable} /></td><td><b>{money(row.net_pay)}</b>{Number(row.net_pay || 0) === 0 && row.payment_note && <small className="payroll-zero-note">{row.payment_note}</small>}</td><td><div className="payroll-row-actions"><button type="button" className="outline-action" disabled={busy || row.reviewed || !reviewing} onClick={() => void mutate(() => payrollApi.resultReview({ p_result_id: row.id, p_reviewed: true }), `${row.full_name} diperiksa.`)}>{row.reviewed ? "Sudah diperiksa" : "Tandai diperiksa"}</button><button type="button" className="outline-action" disabled={busy || !reviewing} onClick={() => { setPaymentRow({ id: row.id, employee_no: row.employee_no, name: row.full_name }); setPayment({ approved: true, manual_net: "", note: "" }); }}>Keputusan</button><PayrollEmployeeActions row={row} runId={selectedRun} editable={["draft", "revision"].includes(detail?.run.status || "")} noteEditable={noteEditable} directDeduction={pendingDeductions.get(row.employee_id)} busy={busy} override={(detail?.overrides as Array<{ payroll_result_id?: string }> || []).find((item) => item.payroll_result_id === row.id)} mutate={mutate} /></div></td></tr>)}</tbody></table></div>{visibleDetails.length === 0 && <p>Belum ada karyawan untuk filter ini.</p>}</section>
      </>}
      {section === "tax" && <section className="standalone-v17-panel"><h2>Laporan PPh21</h2><div className="payroll-table-scroll"><table><thead><tr><th>NIK</th><th>Karyawan</th><th>Entitas</th><th>PTKP</th><th>Bruto</th><th>PPh21</th></tr></thead><tbody>{taxRows.map((row, index) => <tr key={index}><td>{String(row.employee_no || "—")}</td><td>{String(row.full_name || "")}</td><td>{String(row.company || "")}</td><td>{String(row.ptkp_code || "—")}</td><td>{money(row.gross_income)}</td><td>{money(row.pph21_amount)}</td></tr>)}</tbody></table></div></section>}
      {section === "bpjs" && <section className="standalone-v17-panel"><h2>Komponen BPJS payroll</h2><div className="payroll-table-scroll"><table><thead><tr><th>NIK</th><th>Karyawan</th><th>Kesehatan karyawan</th><th>Ketenagakerjaan karyawan</th></tr></thead><tbody>{detail?.details.map((row) => <tr key={row.id}><td>{row.employee_no || "—"}</td><td>{row.full_name}</td><td>{money(row.bpjs_health_amount)}</td><td>{money(row.bpjs_employment_amount)}</td></tr>)}</tbody></table></div></section>}
      <AccountabilityReport key={selectedRun} runId={selectedRun} />
    </>}
    {paymentRow && <div className="modal-backdrop" onMouseDown={() => setPaymentRow(null)}><div className="employee-modal" role="dialog" aria-modal="true" aria-label="Keputusan pembayaran" onMouseDown={(e) => e.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">PAYROLL</p><h2>Keputusan pembayaran</h2></div><button onClick={() => setPaymentRow(null)}>×</button></div><p>NIK {paymentRow.employee_no} · {paymentRow.name}</p><label>Keputusan<select value={String(payment.approved)} onChange={(e) => setPayment({ ...payment, approved: e.target.value === "true" })}><option value="true">Disetujui</option><option value="false">Tidak dibayar</option></select></label><label>Netto manual (opsional)<input type="number" min="0" value={payment.manual_net} onChange={(e) => setPayment({ ...payment, manual_net: e.target.value })} /></label><label>Catatan<input value={payment.note} onChange={(e) => setPayment({ ...payment, note: e.target.value })} /></label><div className="modal-actions"><button onClick={() => setPaymentRow(null)}>Batal</button><button disabled={busy} onClick={() => { void mutate(() => payrollApi.paymentDecision({ p_result_id: paymentRow.id, p_approved: payment.approved, p_manual_net: payment.manual_net ? Number(payment.manual_net) : null, p_note: payment.note || null }), "Keputusan pembayaran tersimpan.").then((ok) => { if (ok) setPaymentRow(null); }); }}>Simpan</button></div></div></div>}
    {reopenModal && <div className="modal-backdrop" onMouseDown={() => setReopenModal(false)}><div className="employee-modal" role="dialog" aria-modal="true" aria-label="Buka revisi payroll" onMouseDown={(e) => e.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">REVISI PAYROLL</p><h2>Buka revisi</h2></div><button onClick={() => setReopenModal(false)}>×</button></div><label>Alasan revisi<input required value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} /></label><div className="modal-actions"><button onClick={() => setReopenModal(false)}>Batal</button><button disabled={busy || !reopenReason.trim()} onClick={() => { const action = detail?.run.status === "paid" ? payrollApi.reopenPaid : payrollApi.reopenLocked; void mutate(() => action({ p_run_id: selectedRun, p_reason: reopenReason.trim() }), "Payroll dibuka untuk revisi.").then((ok) => { if (ok) { setReopenModal(false); setReopenReason(""); } }); }}>Buka revisi</button></div></div></div>}
    <CompensationEditor />
    {pinModal && <PayrollPinDialog onClose={() => setPinModal(false)} />}
  </div>;
}
