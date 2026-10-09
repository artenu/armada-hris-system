"use client";
import { useEffect, useState } from "react";
import { payrollApi } from "../api/payroll.ts";

const money = (value: unknown) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
type Period = { run_id: string; period_start: string; period_end: string; status: string };

export function PayrollReportWorkspace({ director, privileged, grants }: { director: boolean; privileged: boolean; grants: string[] }) {
  const canPph = privileged || grants.includes("PPH21");
  const canEntity = privileged || grants.includes("ENTITY_BREAKDOWN");
  const [periods, setPeriods] = useState<Period[]>([]);
  const [run, setRun] = useState("");
  const [kind, setKind] = useState<"pph" | "entity">(canPph ? "pph" : "entity");
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [final, setFinal] = useState<Array<Record<string, unknown>>>([]);
  async function load(nextKind = kind, nextRun = run) {
    if (!nextRun) { setRows([]); setMessage("Belum ada periode laporan yang dapat dipilih."); return; }
    setLoading(true);
    const result = nextKind === "pph" ? await payrollApi.tax({ p_run_id: nextRun }) : await payrollApi.entityBreakdown({ p_run_id: nextRun });
    setLoading(false);
    if (result.error) { setRows([]); setMessage(result.error.message); return; }
    setRows(result.data?.rows || []);
    const value = result.data as { available_periods?: Period[]; run_id?: string } | null;
    if (value?.available_periods?.length) setPeriods(value.available_periods);
    setRun(value?.run_id || nextRun); setMessage("");
  }
  useEffect(() => {
    let active = true;
    async function initialize() {
      const result = director ? await payrollApi.directorFinal() : privileged ? await payrollApi.workspace() : await payrollApi.slips();
      if (!active) return;
      if (result.error) { setMessage(result.error.message); setLoading(false); return; }
      const source = director ? result.data as Array<Record<string, unknown>> || []
        : privileged ? (result.data as { runs?: Array<Record<string, unknown>> } | null)?.runs || []
        : result.data as Array<Record<string, unknown>> || [];
      if (director) setFinal(source);
      const options = [...new Map(source.filter((row) => row.payroll_run_id).map((row) => [String(row.payroll_run_id), {
        run_id: String(row.payroll_run_id), period_start: String(row.period_start),
        period_end: String(row.period_end), status: String(row.status || ""),
      }]))].map(([, option]) => option);
      setPeriods(options);
      const first = options[0]?.run_id || "";
      setRun(first);
      if (first) await load(canPph ? "pph" : "entity", first);
      else { setMessage("Belum ada periode laporan yang dapat dipilih."); setLoading(false); }
    }
    void initialize();
    return () => { active = false; };
  }, [director, privileged, canPph]);
  return <div className="payroll-page"><div className="employee-titlebar"><div><p className="eyebrow">LAPORAN KEUANGAN</p><h1>Laporan Payroll</h1><p>Akses laporan mengikuti persetujuan HCGA dan peran Direktur.</p></div></div>
    {loading && <p role="status">Memuat laporan payroll…</p>}
    {message && <div className="request-feedback" role="status">{message}</div>}
    <section className="standalone-v17-panel"><div className="payroll-report-filters"><select aria-label="Jenis laporan" value={kind} onChange={(e) => { const value = e.target.value as "pph" | "entity"; setKind(value); void load(value, run); }}>{canPph && <option value="pph">PPh21</option>}{canEntity && <option value="entity">Rincian entitas</option>}</select><select aria-label="Periode" value={run} disabled={!periods.length} onChange={(e) => void load(kind, e.target.value)}><option value="" disabled>Pilih periode</option>{periods.map((p) => <option key={p.run_id} value={p.run_id}>{p.period_start} – {p.period_end}</option>)}</select></div>
      <div className="payroll-table-scroll"><table><thead>{kind === "pph" ? <tr><th>Karyawan</th><th>Entitas</th><th>PTKP</th><th>Bruto</th><th>PPh21</th></tr> : <tr><th>Entitas</th><th>Karyawan</th><th>Bruto</th><th>BPJS perusahaan</th><th>BPJS karyawan</th><th>Deposit</th><th>Kasbon</th><th>PPh21</th><th>Netto</th></tr>}</thead><tbody>{rows.map((r, i) => kind === "pph" ? <tr key={i}><td>{String(r.employee_no || "")} · {String(r.full_name || "")}</td><td>{String(r.company || "")}</td><td>{String(r.ptkp_code || "")}</td><td>{money(r.gross_income)}</td><td>{money(r.pph21_amount)}</td></tr> : <tr key={i}><td>{String(r.entitas || "")}</td><td>{String(r.jumlah_karyawan || 0)}</td><td>{money(r.total_bruto)}</td><td>{money(Number(r.iuran_perusahaan_kesehatan || 0) + Number(r.iuran_perusahaan_ketenagakerjaan || 0))}</td><td>{money(Number(r.iuran_karyawan_kesehatan || 0) + Number(r.iuran_karyawan_ketenagakerjaan || 0))}</td><td>{money(r.deposit)}</td><td>{money(r.kasbon)}</td><td>{money(r.pph21)}</td><td>{money(r.total_netto)}</td></tr>)}</tbody></table></div>{!loading && !rows.length && <p>Belum ada baris laporan untuk periode ini.</p>}
    </section>
    {director && <section className="standalone-v17-panel"><h2>Payroll final untuk Direktur</h2><div className="payroll-table-scroll"><table><thead><tr><th>Periode</th><th>Status</th><th>Karyawan</th><th>Bruto</th><th>Potongan</th><th>PPh21</th><th>Netto</th></tr></thead><tbody>{final.map((r, i) => <tr key={i}><td>{String(r.period_start)} – {String(r.period_end)}</td><td>{String(r.status)}</td><td>{String(r.employee_count)}</td><td>{money(r.gross_total)}</td><td>{money(r.deduction_total)}</td><td>{money(r.pph21_total)}</td><td>{money(r.net_total)}</td></tr>)}</tbody></table></div></section>}
  </div>;
}
