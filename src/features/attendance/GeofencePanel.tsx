"use client";
import { useEffect, useState, type FormEvent } from "react";
import { attendanceAdminApi, type GeofenceHistoryRow, type GeofenceRow, type GeofenceWorkspace } from "./api/attendanceAdmin.ts";

const api = attendanceAdminApi();
type Draft = { id: string | null; code: string; name: string; work_location_id: string; latitude: string; longitude: string; radius_m: string; is_active: boolean };
const emptyDraft = (locationId = ""): Draft => ({ id: null, code: "", name: "", work_location_id: locationId, latitude: "", longitude: "", radius_m: "100", is_active: true });
const fromRow = (row: GeofenceRow): Draft => ({ id: row.id, code: row.code, name: row.name, work_location_id: row.work_location_id,
  latitude: String(row.latitude), longitude: String(row.longitude), radius_m: String(row.radius_m), is_active: row.is_active });
const mapsUrl = (lat: number | string, lng: number | string) => `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
const dateTime = (value: string) => new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const describe = (value: Partial<GeofenceRow> | null) => value
  ? `${value.code ?? "—"} · ${value.latitude ?? "—"}, ${value.longitude ?? "—"} · ${value.radius_m ?? "—"} m · ${value.is_active ? "Aktif" : "Nonaktif"}` : "—";

// HCGA "Titik Absensi" (migration 053): the point and radius per work location that
// check-in and check-out are matched against. Points are deactivated, never deleted,
// and every change is kept in a history with the person who made it.
export function GeofencePanel() {
  const [data, setData] = useState<GeofenceWorkspace | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [history, setHistory] = useState<{ row: GeofenceRow; items: GeofenceHistoryRow[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const { data: result, error: loadError } = await api.geofences();
    if (loadError) { setError(loadError.message); return; }
    setData(result ?? { geofences: [], locations: [] });
  }
  useEffect(() => { void load(); }, []);

  const uncovered = (data?.locations ?? []).filter(location => location.active_employees > 0 && location.active_geofences === 0);
  const set = (patch: Partial<Draft>) => setDraft(current => current ? { ...current, ...patch } : current);

  function useMyLocation() {
    if (!navigator.geolocation) { setError("Browser ini tidak dapat membaca lokasi."); return; }
    setError("");
    navigator.geolocation.getCurrentPosition(
      position => set({ latitude: position.coords.latitude.toFixed(7), longitude: position.coords.longitude.toFixed(7) }),
      () => setError("Lokasi perangkat tidak dapat dibaca. Izinkan akses lokasi di browser, lalu coba lagi."),
      { enableHighAccuracy: true, timeout: 15000 });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const latitude = Number(draft.latitude), longitude = Number(draft.longitude), radius = Number(draft.radius_m);
    if (!draft.latitude.trim() || !draft.longitude.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      setError("Isi latitude (-90 s.d. 90) dan longitude (-180 s.d. 180) dengan angka desimal, misalnya -6.1934 dan 106.7712."); return;
    }
    if (!Number.isInteger(radius) || radius < 50 || radius > 1000) { setError("Radius harus bilangan bulat antara 50 dan 1000 meter."); return; }
    setBusy(true); setError(""); setMessage("");
    const { error: saveError } = await api.saveGeofence({ p_id: draft.id, p_code: draft.code.trim(), p_name: draft.name.trim(),
      p_work_location_id: draft.work_location_id, p_latitude: latitude, p_longitude: longitude, p_radius_m: radius, p_is_active: draft.is_active });
    setBusy(false);
    if (saveError) { setError(saveError.message); return; }
    setMessage(draft.id ? `Titik absensi ${draft.code.toUpperCase()} diperbarui.` : `Titik absensi ${draft.code.toUpperCase()} ditambahkan.`);
    setDraft(null);
    await load();
  }

  async function showHistory(row: GeofenceRow) {
    setError("");
    const { data: items, error: historyError } = await api.geofenceHistory({ p_id: row.id });
    if (historyError) { setError(historyError.message); return; }
    setHistory({ row, items: items ?? [] });
  }

  return <section className="settings-card geofence-card">
    <div className="settings-head"><div><h2>Titik Absensi</h2><p>Lokasi dan radius tempat karyawan boleh absen masuk dan pulang, per lokasi kerja.</p></div>
      <button className="primary-action" disabled={busy} onClick={() => { setMessage(""); setError(""); setDraft(emptyDraft(uncovered[0]?.id ?? "")); }}>+ Tambah Titik</button></div>
    {message && <div className="request-feedback" role="status">{message}</div>}
    {error && !draft && <div className="request-feedback" role="alert">{error}</div>}
    {uncovered.length > 0 && <div className="geofence-warning" role="alert"><b>Lokasi kerja tanpa titik absensi aktif</b>
      {uncovered.map(location => <span key={location.id}>{location.name} · {location.active_employees} karyawan aktif tidak bisa absen</span>)}</div>}
    {!data ? <p className="ledger-empty-note">Memuat titik absensi...</p> : !data.geofences.length
      ? <p className="ledger-empty-note">Belum ada titik absensi. Tambahkan titik agar karyawan bisa absen.</p>
      : data.geofences.map(row => <article className="simple-setting geofence-row" key={row.id}>
        <span><b>{row.code} · {row.name}</b><small>{row.work_location_name || "—"} · radius {row.radius_m} m</small>
          <small><a href={mapsUrl(row.latitude, row.longitude)} target="_blank" rel="noreferrer">{row.latitude}, {row.longitude} · Lihat di Google Maps</a></small></span>
        <i className={row.is_active ? "opened" : "locked"}>{row.is_active ? "Aktif" : "Nonaktif"}</i>
        <div className="geofence-actions"><button className="outline-action" disabled={busy} onClick={() => { setMessage(""); setError(""); setDraft(fromRow(row)); }}>Ubah</button>
          <button className="outline-action" disabled={busy} onClick={() => void showHistory(row)}>Riwayat</button></div>
      </article>)}

    {draft && <div className="modal-backdrop" onMouseDown={() => { if (!busy) setDraft(null); }}>
      <form className="employee-modal geofence-modal" role="dialog" aria-modal="true" aria-label="Titik absensi" onSubmit={save} onMouseDown={event => event.stopPropagation()}>
        <div className="modal-heading"><div><p className="eyebrow">ABSENSI</p><h2>{draft.id ? "Ubah titik absensi" : "Tambah titik absensi"}</h2></div>
          <button type="button" aria-label="Tutup" disabled={busy} onClick={() => setDraft(null)}>×</button></div>
        {error && <div className="request-feedback" role="alert">{error}</div>}
        <div className="geofence-form">
          <label>Kode<input required maxLength={40} value={draft.code} onChange={event => set({ code: event.target.value })} placeholder="Contoh: KTR-JKT" /></label>
          <label>Nama titik<input required maxLength={120} value={draft.name} onChange={event => set({ name: event.target.value })} placeholder="Contoh: Kantor Kebon Jeruk" /></label>
          <label className="full-field">Lokasi kerja<select required value={draft.work_location_id} onChange={event => set({ work_location_id: event.target.value })}>
            <option value="">Pilih lokasi kerja</option>
            {(data?.locations ?? []).map(location => <option key={location.id} value={location.id}>{location.name}{location.city ? ` · ${location.city}` : ""} ({location.active_employees} karyawan aktif)</option>)}</select></label>
          <label>Latitude<input required inputMode="decimal" value={draft.latitude} onChange={event => set({ latitude: event.target.value })} placeholder="-6.1934" /></label>
          <label>Longitude<input required inputMode="decimal" value={draft.longitude} onChange={event => set({ longitude: event.target.value })} placeholder="106.7712" /></label>
          <label>Radius (meter)<input required type="number" min={50} max={1000} step={1} value={draft.radius_m} onChange={event => set({ radius_m: event.target.value })} /></label>
          <label className="geofence-active"><input type="checkbox" checked={draft.is_active} onChange={event => set({ is_active: event.target.checked })} /> Aktif</label>
        </div>
        <div className="geofence-locate">
          <button type="button" className="outline-action" onClick={useMyLocation}>Pakai lokasi saya sekarang</button>
          {draft.latitude && draft.longitude && <a href={mapsUrl(draft.latitude, draft.longitude)} target="_blank" rel="noreferrer">Periksa titik di Google Maps</a>}
          <small>Berdiri di lokasi kantor saat memakai lokasi perangkat. Radius 100–200 m cukup untuk satu gedung; nilai terlalu besar membuat absen bisa dilakukan dari luar kantor.</small>
        </div>
        <div className="modal-actions"><button type="button" className="outline-action" disabled={busy} onClick={() => setDraft(null)}>Batal</button>
          <button type="submit" className="primary-action" disabled={busy}>{busy ? "Menyimpan..." : "Simpan titik"}</button></div>
      </form>
    </div>}

    {history && <div className="modal-backdrop" onMouseDown={() => setHistory(null)}>
      <section className="employee-modal geofence-modal" role="dialog" aria-modal="true" aria-label="Riwayat titik absensi" onMouseDown={event => event.stopPropagation()}>
        <div className="modal-heading"><div><p className="eyebrow">RIWAYAT PERUBAHAN</p><h2>{history.row.code} · {history.row.name}</h2></div>
          <button type="button" aria-label="Tutup" onClick={() => setHistory(null)}>×</button></div>
        {!history.items.length ? <p className="ledger-empty-note">Belum ada perubahan tercatat sejak riwayat diaktifkan.</p>
          : <div className="geofence-history">{history.items.map(item => <article key={item.id}>
            <b>{item.action === "created" ? "Dibuat" : "Diubah"} oleh {item.actor_name}</b><small>{dateTime(item.created_at)}</small>
            {item.before && <span>Sebelum: {describe(item.before)}</span>}<span>Sesudah: {describe(item.after)}</span></article>)}</div>}
        <div className="modal-actions"><button type="button" className="outline-action" onClick={() => setHistory(null)}>Tutup</button></div>
      </section>
    </div>}
  </section>;
}
