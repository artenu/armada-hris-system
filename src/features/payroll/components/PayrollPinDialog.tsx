"use client";
import { useState, type FormEvent } from "react";
import { payrollApi } from "../api/payroll.ts";

export function PayrollPinDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(current) || !/^\d{6}$/.test(next)) { setMessage("PIN harus terdiri dari 6 angka."); return; }
    if (next !== confirm) { setMessage("Konfirmasi PIN baru belum sama."); return; }
    setBusy(true); setMessage("");
    try {
      const result = await payrollApi.changePin({ p_current_pin: current, p_new_pin: next });
      if (result.error) setMessage(result.error.message);
      else onClose();
    } finally { setBusy(false); }
  }
  const pinInput = (label: string, value: string, setValue: (value: string) => void) => <label>{label}<input required type="password" autoComplete="new-password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={value} onChange={(event) => setValue(event.target.value.replace(/\D/g, ""))} /></label>;
  return <div className="modal-backdrop" onMouseDown={onClose}><form className="employee-modal compensation-pin-modal" role="dialog" aria-modal="true" aria-label="Ubah PIN Payroll" onMouseDown={(event) => event.stopPropagation()} onSubmit={(event) => void save(event)}>
    <div className="modal-heading"><div><p className="eyebrow">KEAMANAN PAYROLL</p><h2>Ubah PIN Payroll</h2></div><button type="button" aria-label="Tutup" onClick={onClose}>×</button></div>
    <p>Masukkan PIN saat ini, lalu pilih PIN baru 6 angka.</p>
    {pinInput("PIN saat ini", current, setCurrent)}
    {pinInput("PIN baru", next, setNext)}
    {pinInput("Ulangi PIN baru", confirm, setConfirm)}
    {message && <div className="request-feedback" role="alert">{message}</div>}
    <div className="modal-actions"><button type="button" className="reject-button" onClick={onClose}>Batal</button><button type="submit" className="primary-action" disabled={busy || current.length !== 6 || next.length !== 6 || confirm.length !== 6}>{busy ? "Menyimpan…" : "Simpan PIN Baru"}</button></div>
  </form></div>;
}
