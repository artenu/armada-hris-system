import type { PayrollRun } from "../types.ts";

const money = (value: number) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;

export function PayrollPeriodOverview({ run }: { run: PayrollRun | undefined }) {
  if (!run) return null;
  const values = [
    ["Karyawan", String(run.employee_count)],
    ["Total bruto", money(run.gross_income)],
    ["PPh21", money(run.pph21_total)],
    ["Total netto", money(run.net_pay_total)],
  ];
  return <section className="payroll-overview" aria-label="Ringkasan periode payroll">
    {values.map(([label, value]) => <div className="payroll-overview-card" key={label}><span>{label}</span><strong>{value}</strong></div>)}
  </section>;
}
