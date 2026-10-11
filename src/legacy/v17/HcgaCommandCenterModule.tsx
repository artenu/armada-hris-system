"use client";
import { useState } from "react";
import HcgaWorkInstructionModule from "./HcgaWorkInstructionModule";
import HandoverNoteModule from "./HandoverNoteModule";

// Wrapper tab murni untuk navigasi menu tunggal "HCGA Command Center".
// Modul-modul di baliknya (Instruksi Kerja, Tanda Terima) tetap berdiri
// sendiri (file, RPC, dan tabel Supabase masing-masing terpisah) agar mudah
// dinonaktifkan/diperbaiki satu per satu tanpa saling bergantung.
// Catatan: Rekrutmen dipisah menjadi menu tersendiri (lihat RecruitmentModule.tsx),
// tidak lagi menjadi sub-tab di sini.
export default function HcgaCommandCenterModule({ admin, director = false }: { admin: boolean; director?: boolean }) {
  const [tab, setTab] = useState<"instruksi" | "tandaTerima">("instruksi");
  return (
    <section className="hcga-command-center">
      <div className="training-category-filter">
        <button type="button" className={tab === "instruksi" ? "active" : ""} onClick={() => setTab("instruksi")}>Instruksi Kerja</button>
        <button type="button" className={tab === "tandaTerima" ? "active" : ""} onClick={() => setTab("tandaTerima")}>Tanda Terima</button>
      </div>
      {tab === "instruksi" ? (
        <HcgaWorkInstructionModule admin={admin} director={director} />
      ) : (
        <HandoverNoteModule admin={admin} director={director} />
      )}
    </section>
  );
}
