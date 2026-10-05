"use client";
import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

// ============================================================
// V17.14: alamat domisili KANDIDAT REKRUTMEN, dibuat SATU KALI dan dipakai
// bersama oleh CandidateSelfFillForm.tsx (form isi mandiri publik) dan
// RecruitmentModule.tsx (panel Biodata admin HCGA) -- supaya keduanya
// PERSIS sinkron dengan pola dropdown wilayah berjenjang (provinsi -> kota
// /kabupaten -> kecamatan -> kelurahan/desa -> kode pos otomatis) yang
// SUDAH dipakai di biodata karyawan (lihat StructuredAddressEditor di
// app/page.tsx). Sebelumnya alamat kandidat cuma input teks bebas satu
// baris, tidak nyambung ke tabel wilayah indonesia_provinces/cities/
// districts/villages sama sekali -- lihat migrasi
// add_candidate_structured_address_bank_and_screening_fields.
//
// Komponen ini SENGAJA tidak menyimpan sendiri (tidak ada tombol simpan/RPC
// di sini) -- pemanggil yang menyimpan payload alamat lewat RPC
// save_hcga_recruitment_candidate_profile / submit_candidate_self_fill
// masing-masing (kolom domicile_address teks gabungan dihasilkan OTOMATIS
// di server lewat format_indonesia_address()).
// ============================================================

export type CandidateDomicileAddress = {
  street_address: string;
  province_code: string;
  city_code: string;
  district_code: string;
  village_code: string;
  postal_code: string;
};

// Daftar kode PTKP -- SATU sumber dipakai bersama oleh form hire karyawan
// (RecruitmentModule.tsx -> LettersAndHirePanel) dan biodata kandidat
// (CandidateSelfFillForm.tsx & BiodataPanel), supaya kandidat bisa mengisi
// status PTKP-nya sendiri dan admin tinggal lanjut/konfirmasi saat hire,
// bukan input ulang dari nol (V17.15).
export const PTKP_OPTIONS = ["TK/0", "K/0", "K/1", "K/2", "K/3"];

export function blankCandidateAddress(): CandidateDomicileAddress {
  return { street_address: "", province_code: "", city_code: "", district_code: "", village_code: "", postal_code: "" };
}

// Kontrol Ya/Tidak generik untuk pertanyaan skrining kandidat (V17.14).
// Dipakai bersama oleh CandidateSelfFillForm.tsx dan RecruitmentModule.tsx
// supaya tampilan & perilaku (tri-state: belum dijawab / ya / tidak) sama
// persis di kedua jalur (isi mandiri kandidat & isi oleh admin HCGA).
export function YesNoQuestion({
  label,
  value,
  onChange,
  disabled = false,
  name,
}: {
  label: string;
  value: boolean | null;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  name?: string;
}) {
  const groupName = name || label.replace(/\s+/g, "-").toLowerCase();
  return (
    <div className="yesno-question">
      <span className="yesno-question-label">{label}</span>
      <div className="yesno-question-options">
        <label className={`yesno-option ${value === true ? "active" : ""}`}>
          <input type="radio" name={groupName} disabled={disabled} checked={value === true} onChange={() => onChange(true)} /> Ya
        </label>
        <label className={`yesno-option ${value === false ? "active" : ""}`}>
          <input type="radio" name={groupName} disabled={disabled} checked={value === false} onChange={() => onChange(false)} /> Tidak
        </label>
      </div>
    </div>
  );
}

type RegionOption = { code: string; name: string; province_code?: string; city_code?: string; district_code?: string; postal_code?: string | null };

export function CandidateDomicileAddressFields({
  value,
  onChange,
  disabled = false,
  wideClassName = "wide",
}: {
  value: CandidateDomicileAddress;
  onChange: (patch: Partial<CandidateDomicileAddress>) => void;
  disabled?: boolean;
  wideClassName?: string;
}) {
  const [provinces, setProvinces] = useState<RegionOption[]>([]);
  const [cities, setCities] = useState<RegionOption[]>([]);
  const [districts, setDistricts] = useState<RegionOption[]>([]);
  const [villages, setVillages] = useState<RegionOption[]>([]);
  const [regionMsg, setRegionMsg] = useState("");
  const loadedLevels = useRef(new Set<string>());

  useEffect(() => {
    supabase
      .from("indonesia_provinces")
      .select("code,name")
      .order("name")
      .then(({ data, error }) => {
        if (error) { setRegionMsg(`Provinsi gagal dimuat: ${error.message}`); return; }
        setProvinces((data as RegionOption[] | null) ?? []);
      });
  }, []);

  async function loadLevel(level: "cities" | "districts" | "villages", parentCode: string) {
    if (!parentCode) return;
    const key = `${level}:${parentCode}`;
    if (loadedLevels.current.has(key)) return;
    loadedLevels.current.add(key);
    try {
      if (level === "cities") {
        const { data, error } = await supabase.from("indonesia_cities").select("code,name,province_code").eq("province_code", parentCode).order("name");
        if (error) throw error;
        setCities((current) => [...current.filter((x) => x.province_code !== parentCode), ...((data as RegionOption[] | null) ?? [])]);
      } else if (level === "districts") {
        const { data, error } = await supabase.from("indonesia_districts").select("code,name,city_code").eq("city_code", parentCode).order("name");
        if (error) throw error;
        setDistricts((current) => [...current.filter((x) => x.city_code !== parentCode), ...((data as RegionOption[] | null) ?? [])]);
      } else {
        const { data, error } = await supabase.from("indonesia_villages").select("code,name,district_code,postal_code").eq("district_code", parentCode).order("name");
        if (error) throw error;
        setVillages((current) => [...current.filter((x) => x.district_code !== parentCode), ...((data as RegionOption[] | null) ?? [])]);
      }
    } catch (error) {
      setRegionMsg(error instanceof Error ? `Data wilayah gagal dimuat: ${error.message}` : "Data wilayah gagal dimuat. Silakan coba kembali.");
    }
  }

  useEffect(() => { if (value.province_code) void loadLevel("cities", value.province_code); }, [value.province_code]);
  useEffect(() => { if (value.city_code) void loadLevel("districts", value.city_code); }, [value.city_code]);
  useEffect(() => { if (value.district_code) void loadLevel("villages", value.district_code); }, [value.district_code]);

  return (
    <>
      <label>
        Provinsi
        <select
          disabled={disabled}
          value={value.province_code}
          onChange={(e) => { onChange({ province_code: e.target.value, city_code: "", district_code: "", village_code: "", postal_code: "" }); void loadLevel("cities", e.target.value); }}
        >
          <option value="">Pilih provinsi</option>
          {provinces.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select>
      </label>
      <label>
        Kota / Kabupaten
        <select
          disabled={disabled || !value.province_code}
          value={value.city_code}
          onChange={(e) => { onChange({ city_code: e.target.value, district_code: "", village_code: "", postal_code: "" }); void loadLevel("districts", e.target.value); }}
        >
          <option value="">Pilih kota / kabupaten</option>
          {cities.filter((x) => x.province_code === value.province_code).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select>
      </label>
      <label>
        Kecamatan
        <select
          disabled={disabled || !value.city_code}
          value={value.district_code}
          onChange={(e) => { onChange({ district_code: e.target.value, village_code: "", postal_code: "" }); void loadLevel("villages", e.target.value); }}
        >
          <option value="">Pilih kecamatan</option>
          {districts.filter((x) => x.city_code === value.city_code).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select>
      </label>
      <label>
        Kelurahan / Desa
        <select
          disabled={disabled || !value.district_code}
          value={value.village_code}
          onChange={(e) => {
            const village = villages.find((x) => x.code === e.target.value);
            onChange({ village_code: e.target.value, postal_code: village?.postal_code || "" });
          }}
        >
          <option value="">Pilih kelurahan / desa</option>
          {villages.filter((x) => x.district_code === value.district_code).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select>
      </label>
      <label>
        Kode Pos
        <input readOnly disabled={disabled} value={value.postal_code} placeholder="Terisi otomatis" />
      </label>
      <label className={wideClassName}>
        Nama Jalan / Nomor / RT-RW
        <textarea rows={2} disabled={disabled} value={value.street_address} onChange={(e) => onChange({ street_address: e.target.value })} />
      </label>
      {regionMsg && <p className={wideClassName} style={{ fontSize: 11, color: "#b23b3b", margin: 0 }}>{regionMsg}</p>}
    </>
  );
}
