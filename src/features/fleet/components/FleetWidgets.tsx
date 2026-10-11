// Extracted unchanged from FleetModule.tsx (frontend finalization).
import type { TireRow, ServiceOrderRow, ServiceMechanicRow } from "../types";
import { tireWearColor, TIRE_POSITIONS } from "../utils";
import { useState, useEffect } from "react";
import { fleet } from "../api/fleet.ts";

export function KmInput({ value, onChange, required, placeholder }: { value: string; onChange: (v: string) => void; required?: boolean; placeholder?: string }) {
  const formatted = value ? Number(value).toLocaleString("id-ID") : "";
  return (
    <input
      type="text"
      inputMode="numeric"
      value={formatted}
      placeholder={placeholder || "0"}
      required={required}
      onChange={e => onChange(e.target.value.replace(/[^0-9]/g, ""))}
    />
  );
}
export function TirePositionDiagram({ tires, onPick }: { tires: TireRow[]; onPick: (pos: string) => void }) {
  const byPos: Record<string, TireRow> = {};
  for (const t of tires) if (t.current_position_code) byPos[t.current_position_code] = t;
  function dot(code: string, cx: number, cy: number) {
    const t = byPos[code];
    return (
      <g key={code} onClick={() => onPick(code)} style={{ cursor: "pointer" }}>
        <circle cx={cx} cy={cy} r={8} fill={tireWearColor(t?.wear_pct_tapak)} />
        <title>{code}{t ? ` · ${t.tire_id_code} · ${t.wear_pct_tapak != null ? `${(t.wear_pct_tapak * 100).toFixed(0)}%` : "-"}` : " · kosong"}</title>
      </g>
    );
  }
  return (
    <svg viewBox="0 0 220 400" width="220" height="400" className="tire-diagram">
      <rect x="60" y="4" width="100" height="146" rx="8" fill="#eef1f5" />
      <text x="110" y="17" textAnchor="middle" fontSize="8" fontWeight="800" fill="#5c6b80">KEPALA (HEAD UNIT)</text>
      <rect x="85" y="22" width="50" height="26" rx="6" fill="#e5e7eb" />
      {dot("STEER-FL", 70, 34)}{dot("STEER-FR", 150, 34)}
      <text x="18" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      <text x="50" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="170" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="202" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      {dot("HD-LO", 18, 100)}{dot("HD-LI", 50, 100)}{dot("HD-RI", 170, 100)}{dot("HD-RO", 202, 100)}
      <text x="110" y="128" textAnchor="middle" fontSize="6.5" fill="#9aa5b3">As belakang kepala</text>
      <rect x="104" y="152" width="12" height="16" fill="#c7ccd4" />
      <rect x="60" y="172" width="100" height="196" rx="8" fill="#eef1f5" />
      <text x="110" y="185" textAnchor="middle" fontSize="8" fontWeight="800" fill="#5c6b80">CHASSIS / TRAILER</text>
      <text x="18" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      <text x="50" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="170" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="202" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      {dot("TR-A1-LO", 18, 224)}{dot("TR-A1-LI", 50, 224)}{dot("TR-A1-RI", 170, 224)}{dot("TR-A1-RO", 202, 224)}
      {dot("TR-A2-LO", 18, 285)}{dot("TR-A2-LI", 50, 285)}{dot("TR-A2-RI", 170, 285)}{dot("TR-A2-RO", 202, 285)}
      {dot("TR-A3-LO", 18, 346)}{dot("TR-A3-LI", 50, 346)}{dot("TR-A3-RI", 170, 346)}{dot("TR-A3-RO", 202, 346)}
      <text x="110" y="386" textAnchor="middle" fontSize="8" fill="#8592a3">Titik dekat badan = Dalam &middot; titik di tepi = Luar</text>
    </svg>
  );
}
export function InspectionTireDiagram({ values, selected, onSelect }: { values: Record<string, { mechanic_condition_pct: string }>; selected: string | null; onSelect: (pos: string) => void }) {
  function dot(code: string, cx: number, cy: number) {
    const label = TIRE_POSITIONS.find(p => p.code === code)?.label || code;
    const raw = values[code]?.mechanic_condition_pct;
    const pct = raw ? Number(raw) : null;
    const color = pct == null ? "#c7ccd4" : pct < 40 ? "#d32f2f" : pct < 70 ? "#b08000" : "#0f6e56";
    const isSelected = selected === code;
    return (
      <g key={code} onClick={() => onSelect(code)} style={{ cursor: "pointer" }}>
        <circle cx={cx} cy={cy} r={9} fill={color} stroke={isSelected ? "#16263b" : "#fff"} strokeWidth={isSelected ? 2.5 : 1.5} />
        <title>{label}{pct != null ? ` · ${pct}%` : " · belum diisi"}</title>
      </g>
    );
  }
  return (
    <svg viewBox="0 0 220 400" width="220" height="400" className="tire-diagram">
      <rect x="60" y="4" width="100" height="146" rx="8" fill="#eef1f5" />
      <text x="110" y="17" textAnchor="middle" fontSize="8" fontWeight="800" fill="#5c6b80">KEPALA (HEAD UNIT)</text>
      <rect x="85" y="22" width="50" height="26" rx="6" fill="#e5e7eb" />
      {dot("STEER-FL", 70, 34)}{dot("STEER-FR", 150, 34)}
      <text x="18" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      <text x="50" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="170" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="202" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      {dot("HD-LO", 18, 100)}{dot("HD-LI", 50, 100)}{dot("HD-RI", 170, 100)}{dot("HD-RO", 202, 100)}
      <text x="110" y="128" textAnchor="middle" fontSize="6.5" fill="#9aa5b3">As belakang kepala</text>
      <rect x="104" y="152" width="12" height="16" fill="#c7ccd4" />
      <rect x="60" y="172" width="100" height="196" rx="8" fill="#eef1f5" />
      <text x="110" y="185" textAnchor="middle" fontSize="8" fontWeight="800" fill="#5c6b80">CHASSIS / TRAILER</text>
      <text x="18" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      <text x="50" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="170" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="202" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      {dot("TR-A1-LO", 18, 224)}{dot("TR-A1-LI", 50, 224)}{dot("TR-A1-RI", 170, 224)}{dot("TR-A1-RO", 202, 224)}
      {dot("TR-A2-LO", 18, 285)}{dot("TR-A2-LI", 50, 285)}{dot("TR-A2-RI", 170, 285)}{dot("TR-A2-RO", 202, 285)}
      {dot("TR-A3-LO", 18, 346)}{dot("TR-A3-LI", 50, 346)}{dot("TR-A3-RI", 170, 346)}{dot("TR-A3-RO", 202, 346)}
      <text x="110" y="386" textAnchor="middle" fontSize="8" fill="#8592a3">Titik dekat badan = Dalam &middot; titik di tepi = Luar</text>
    </svg>
  );
}
export function EvidencePickerMechanicRow({ employeeId, mechanicName, pick, onChange }: { employeeId: string; mechanicName: string; pick: string; onChange: (v: string) => void }) {
  const [items, setItems] = useState<{ target_item_id: string; item_name: string }[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  useEffect(() => {
    (async () => {
      const { data } = await fleet.listEmployeeActiveKpiItems({ p_employee_id: employeeId });
      setItems((data || []) as { target_item_id: string; item_name: string }[]);
      setLoadingItems(false);
    })();
  }, [employeeId]);
  return (
    <div className="fleet-form-grid">
      {loadingItems ? (
        <p>Memuat indikator KPI {mechanicName}…</p>
      ) : items.length === 0 ? (
        <p className="fleet-hint">{mechanicName} belum punya siklus KPI aktif dengan indikator yang bisa dipilih.</p>
      ) : (
        <label>Indikator KPI — {mechanicName}
          <select value={pick} onChange={e => onChange(e.target.value)}>
            <option value="">— Lewati —</option>
            {items.map(i => <option key={i.target_item_id} value={i.target_item_id}>{i.item_name}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
export function EvidencePickerModal({ order, onClose, onPick, busy }: { order: ServiceOrderRow; onClose: () => void; onPick: (picks: Record<string, string>) => void; busy: boolean }) {
  const [picks, setPicks] = useState<Record<string, string>>({});
  const mechanicsWithEmployee = order.mechanics.filter(m => m.employee_id) as (ServiceMechanicRow & { employee_id: string })[];
  const anyPicked = Object.values(picks).some(Boolean);
  return (
    <div className="fleet-modal-overlay" onClick={onClose}>
      <div className="fleet-modal fleet-modal-small" onClick={e => e.stopPropagation()}>
        <header><h2>Jadikan Bukti KPI — {order.service_no}</h2><button type="button" onClick={onClose}>×</button></header>
        <div className="fleet-modal-body">
          {mechanicsWithEmployee.length === 0 ? (
            <p className="fleet-hint">Mekanik pada kartu ini belum terhubung ke akun karyawan, sehingga tidak bisa dipilih target KPI-nya. Hubungkan mekanik ke data karyawan terlebih dahulu.</p>
          ) : (
            mechanicsWithEmployee.map(m => (
              <EvidencePickerMechanicRow
                key={m.employee_id}
                employeeId={m.employee_id}
                mechanicName={m.mechanic_name}
                pick={picks[m.employee_id] || ""}
                onChange={v => setPicks(prev => ({ ...prev, [m.employee_id]: v }))}
              />
            ))
          )}
        </div>
        <footer>
          <button type="button" onClick={onClose}>Batal</button>
          <button type="button" className="primary-action" disabled={!anyPicked || busy} onClick={() => onPick(picks)}>Simpan Evidence</button>
        </footer>
      </div>
    </div>
  );
}
