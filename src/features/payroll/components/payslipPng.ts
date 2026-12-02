import type { StandaloneProfile } from "../../../lib/api/apiClient.ts";
import type { Payslip } from "../types.ts";

// V17.37 canvas export, with identity supplied by the standalone own-profile API.
export function downloadPayslipPng(slip: Payslip, employee: StandaloneProfile["employee"]) {
  const money = (value: unknown) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value || 0));
  const canvas = document.createElement("canvas"); canvas.width = 1600; canvas.height = 1000;
  const ctx = canvas.getContext("2d"); if (!ctx) return;
  const text = (value: string, x: number, y: number, size = 22, weight = "400", align: CanvasTextAlign = "left", color = "#242424") => { ctx.font = `${weight} ${size}px Arial`; ctx.textAlign = align; ctx.fillStyle = color; ctx.fillText(value, x, y); };
  const line = (x1: number, y1: number, x2: number, y2: number, color = "#c7392b", width = 3) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 1600, 1000);
  if (slip.payroll_group === "ARTHA") text(slip.company_name || "PT Artha Teknologi Nusantara", 70, 70, 32, "700", "left", "#c7392b");
  else { text("ARMADA GROUP", 70, 70, 36, "700", "left", "#c7392b"); text("Jl. Raya Perjuangan No. 11F Kebon Jeruk Jakarta Barat", 70, 104, 17, "400", "left", "#666"); }
  text(slip.status === "approved" ? "PROFORMA SLIP GAJI" : "SLIP GAJI", 1530, 70, 34, "700", "right", "#c7392b"); text(new Date(`${slip.period_end}T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" }), 1530, 104, 17, "400", "right", "#666"); line(70, 130, 1530, 130);
  if (slip.status === "approved") { ctx.fillStyle = "#fff2c7"; ctx.fillRect(70, 148, 1460, 48); text("PROFORMA - Belum merupakan bukti pembayaran dan masih dapat dikoreksi sebelum transfer.", 800, 180, 18, "700", "center", "#7a5700"); }
  ctx.fillStyle = "#f5f5f5"; ctx.fillRect(70, 215, 1460, 135);
  const identity = [["Nama karyawan", employee?.full_name || "-"], ["NIK", employee?.employee_no || "-"], ["Jabatan", employee?.position || "-"], ["No. rekening", slip.bank_account_masked ? `${slip.bank_account_masked} (${slip.bank_name || ""})` : "-"], ["Hari dibayar", `${slip.payable_days ?? "-"} / ${slip.standard_work_days ?? "-"} hari`], ["Periode", `${slip.period_start} – ${slip.period_end}`]];
  identity.forEach(([label, value], i) => { const col = i % 3, row = Math.floor(i / 3), x = 95 + col * 490, y = 255 + row * 58; text(label, x, y, 16, "400", "left", "#777"); text(value, x + 145, y, 17, "700"); });
  const income: Array<[string, unknown]> = [["Gaji Pokok", slip.base_salary], ["Uang Kerajinan", slip.attendance_allowance], ["Tunjangan (Pulsa/Transport/Jabatan)", slip.fixed_allowance], ["Uang Makan", slip.meal_allowance]];
  const deduction: Array<[string, unknown]> = [["Kasbon", slip.cash_advance], ["Potongan Absensi", slip.attendance_deduction], ["PPh 21", slip.pph21_amount], ["BPJS Kesehatan", slip.bpjs_health_amount], ["BPJS TK", slip.bpjs_employment_amount], ["Deposit", slip.deposit_amount]];
  if (Number(slip.direct_deduction || 0) > 0) deduction.push(["Potongan Langsung", slip.direct_deduction]);
  text("PENGHASILAN", 70, 400, 22, "700", "left", "#119663"); line(70, 415, 760, 415, "#20a773"); text("POTONGAN", 840, 400, 22, "700", "left", "#c7392b"); line(840, 415, 1530, 415);
  income.forEach(([label, value], i) => { const y = 460 + i * 48; text(label, 70, y, 18); text(money(value), 760, y, 18, "700", "right"); });
  const deductionStep = deduction.length > 6 ? 33 : 39;
  deduction.forEach(([label, value], i) => { const y = 460 + i * deductionStep; text(label, 840, y, 18); text(`(${money(value)})`, 1530, y, 18, "700", "right"); });
  line(70, 660, 760, 660, "#777", 1); text("Total penghasilan", 70, 697, 19, "700"); text(money(slip.gross_income), 760, 697, 19, "700", "right"); line(840, 700, 1530, 700, "#777", 1); text("Total potongan", 840, 737, 19, "700"); text(`(${money(slip.total_deduction)})`, 1530, 737, 19, "700", "right");
  ctx.fillStyle = "#c93528"; ctx.fillRect(70, 775, 1460, 82); text("GAJI DITERIMA (TAKE-HOME)", 105, 827, 24, "700", "left", "#fff"); text(money(slip.net_pay), 1495, 827, 34, "700", "right", "#fff");
  text("Karyawan", 280, 905, 16, "400", "center", "#555"); text(employee?.full_name || "-", 280, 956, 17, "700", "center"); text("HRD / Pimpinan", 1320, 905, 16, "400", "center", "#555"); text("Supervisor HCGA", 1320, 956, 17, "700", "center");
  canvas.toBlob(blob => { if (!blob) return; const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${slip.status === "approved" ? "Proforma" : "SlipGaji"}_${employee?.employee_no || "Karyawan"}_${slip.period_end.slice(0, 7)}.png`; anchor.click(); URL.revokeObjectURL(url); }, "image/png");
}
