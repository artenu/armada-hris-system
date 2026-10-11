// Extracted unchanged from OfficeVehicleModule.tsx (frontend finalization).
import { fuelColor, TIRE_POSITIONS, CHECKLIST_ICON_PATHS, CHECKLIST_CATEGORIES, BODY_SIDES } from "../utils";
import type { ChecklistItem, BodyPhotos, BodySide, BodyCondition } from "../types";

export function FuelBar({ value, onChange }: { value: number; onChange?: (next: number) => void }) {
  const segments = [1, 2, 3, 4, 5];
  return (
    <div className="ovm-fuelbar">
      <span className="ovm-fuelbar-label">E</span>
      <div className="ovm-fuelbar-track">
        {segments.map(n => (
          <button
            key={n}
            type="button"
            disabled={!onChange}
            aria-label={`Level bahan bakar ${n} dari 5`}
            className="ovm-fuelbar-seg"
            style={value >= n ? { background: fuelColor(value) } : undefined}
            onClick={() => onChange && onChange(n)}
          />
        ))}
      </div>
      <span className="ovm-fuelbar-label">F</span>
    </div>
  );
}
export function TirePsiGrid({ value, onChange, readOnly }: { value: Record<string, string>; onChange?: (key: string, next: string) => void; readOnly?: boolean }) {
  return (
    <div className="ovm-tire-grid">
      {TIRE_POSITIONS.map(pos => (
        <label key={pos.key} className="ovm-tire-cell">
          <span>{pos.label}</span>
          <div className="ovm-tire-input">
            <input
              type="number"
              min={0}
              max={80}
              inputMode="decimal"
              value={value[pos.key] ?? ""}
              disabled={readOnly}
              placeholder="0"
              onChange={e => onChange && onChange(pos.key, e.target.value)}
            />
            <em>PSI</em>
          </div>
        </label>
      ))}
    </div>
  );
}
export function CategoryIcon({ categoryKey }: { categoryKey: string }) {
  const d = CHECKLIST_ICON_PATHS[categoryKey] || CHECKLIST_ICON_PATHS.lainnya;
  return (
    <span className="ovm-checklist-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    </span>
  );
}
export function ChecklistSection({
  items,
  onChange,
  onAddPhoto,
  onRemovePhoto,
  onViewPhoto,
  uploadingKey,
  readOnly,
}: {
  items: ChecklistItem[];
  onChange: (key: string, patch: Partial<ChecklistItem>) => void;
  onAddPhoto: (key: string, file: File) => void;
  onRemovePhoto: (key: string, path: string) => void;
  onViewPhoto: (path: string) => void;
  uploadingKey: string;
  readOnly?: boolean;
}) {
  return (
    <div className="ovm-checklist">
      {items.map(item => (
        <div className="ovm-checklist-row" key={item.key}>
          <div className="ovm-checklist-row-head">
            <div className="ovm-checklist-row-title">
              <CategoryIcon categoryKey={item.key} />
              <span>{item.label}<small>{CHECKLIST_CATEGORIES.find(c => c.key === item.key)?.hint}</small></span>
            </div>
            {readOnly ? (
              <span className={`ovm-status-pill ${item.status === "catatan" ? "catatan" : "baik"}`}>{item.status === "catatan" ? "Ada catatan" : "Baik"}</span>
            ) : (
              <div className="ovm-checklist-toggle">
                <button type="button" className={item.status === "baik" ? "active-baik" : ""} onClick={() => onChange(item.key, { status: "baik" })}>Baik</button>
                <button type="button" className={item.status === "catatan" ? "active-catatan" : ""} onClick={() => onChange(item.key, { status: "catatan" })}>Ada catatan</button>
              </div>
            )}
          </div>
          {item.status === "catatan" && (
            <div className="ovm-checklist-detail">
              {readOnly ? (
                <p className="ovm-checklist-note-text">{item.note || "Tidak ada catatan tertulis."}</p>
              ) : (
                <textarea
                  placeholder="Jelaskan temuan atau kondisinya…"
                  value={item.note}
                  onChange={e => onChange(item.key, { note: e.target.value })}
                />
              )}
              <div className="ovm-photo-row">
                {(item.photos || []).map(path => (
                  <span className="ovm-photo-chip" key={path}>
                    <button type="button" onClick={() => onViewPhoto(path)}>📷 Lihat foto</button>
                    {!readOnly && <button type="button" className="ovm-photo-remove" aria-label="Hapus foto" onClick={() => onRemovePhoto(item.key, path)}>×</button>}
                  </span>
                ))}
                {!readOnly && (
                  <label className="ovm-photo-add">
                    {uploadingKey === item.key ? "Mengunggah…" : "+ Tambah foto"}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      hidden
                      disabled={uploadingKey === item.key}
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) onAddPhoto(item.key, file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
export function BodyPhotoGrid({
  value,
  onAddPhoto,
  onRemovePhoto,
  onCondition,
  onNote,
  onViewPhoto,
  uploadingSide,
  readOnly,
}: {
  value: BodyPhotos;
  onAddPhoto: (side: BodySide, file: File) => void;
  onRemovePhoto: (side: BodySide) => void;
  onCondition: (side: BodySide, condition: BodyCondition) => void;
  onNote: (side: BodySide, note: string) => void;
  onViewPhoto: (path: string) => void;
  uploadingSide: BodySide | "";
  readOnly?: boolean;
}) {
  return (
    <div className="ovm-bodyphoto-grid">
      {BODY_SIDES.map(side => {
        const item = value[side.key];
        return (
          <div className="ovm-bodyphoto-cell" key={side.key}>
            <div className="ovm-bodyphoto-preview">
              {item?.photo ? (
                <button type="button" className="ovm-bodyphoto-view" onClick={() => onViewPhoto(item.photo)}>📷 Lihat foto</button>
              ) : readOnly ? (
                <span className="ovm-bodyphoto-empty">Tidak ada foto</span>
              ) : (
                <label className="ovm-bodyphoto-add">
                  {uploadingSide === side.key ? "Mengunggah…" : "+ Foto"}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    hidden
                    disabled={uploadingSide === side.key}
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) onAddPhoto(side.key, file);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
            <div className="ovm-bodyphoto-info">
              <p>{side.label}</p>
              {readOnly ? (
                <span className={`ovm-status-pill ${item?.condition === "temuan" ? "catatan" : "baik"}`}>
                  {item ? (item.condition === "temuan" ? "Ada temuan" : "Baik / mulus") : "-"}
                </span>
              ) : (
                <select
                  value={item?.condition || "baik"}
                  disabled={!item?.photo}
                  onChange={e => onCondition(side.key, e.target.value as BodyCondition)}
                >
                  <option value="baik">Baik / mulus</option>
                  <option value="temuan">Ada temuan</option>
                </select>
              )}
              {item?.condition === "temuan" && (
                readOnly ? (
                  <p className="ovm-checklist-note-text">{item.note || "Tidak ada catatan tertulis."}</p>
                ) : (
                  <textarea
                    placeholder="Jelaskan temuan (mis. lecet, penyok)…"
                    value={item.note}
                    onChange={e => onNote(side.key, e.target.value)}
                  />
                )
              )}
              {!readOnly && item?.photo && (
                <button type="button" className="ovm-bodyphoto-remove" onClick={() => onRemovePhoto(side.key)}>Ganti foto</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
