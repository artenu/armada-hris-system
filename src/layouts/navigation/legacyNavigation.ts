// Shared with the V17.37 page so standalone uses the same menu grouping.
const NAV_GROUP_DEFS: { key: string; label: string; items: string[] }[] = [
  { key: "sdm", label: "SDM & Kinerja", items: ["Karyawan", "Rekrutmen", "Organisasi", "KPI", "KPI Saya", "Assessment", "Assessment Saya", "Assessment Organisasi", "Assessment Organisasi Saya", "Pelatihan & Pengembangan"] },
  { key: "ops", label: "Operasional", items: ["Absensi", "Absensi Saya", "Persetujuan", "Penugasan", "Perjalanan Dinas"] },
  { key: "keu", label: "Keuangan", items: ["Payroll", "Kasbon & Deposit", "Slip Gaji", "Laporan Payroll"] },
  { key: "aset", label: "Aset & Inventaris", items: ["Aset Management", "Inventaris Kantor", "Inventaris Karyawan", "Inventaris Saya"] },
  { key: "lain", label: "Lainnya", items: ["Laporan Eksekutif", "Pengumuman", "Layanan Saya", "Akun", "Pengaturan", "Profil Saya"] },
];

const STANDALONE_ITEMS: Record<string, string[]> = {
  sdm: ["Pelatihan Saya", "HCGA Command Center"],
  ops: ["Kehadiran", "Cuti / Izin"],
  aset: ["Tanda Terima"],
  lain: ["Layanan / Request"],
};

export function groupNavigation(navigation: string[], standalone = false) {
  const solo: string[] = [];
  const groups: { key: string; label: string; items: string[] }[] = [];
  navigation.forEach((item) => {
    if (item === "Beranda") { solo.push(item); return; }
    const def = NAV_GROUP_DEFS.find((group) => group.items.includes(item) || (standalone && STANDALONE_ITEMS[group.key]?.includes(item)));
    if (!def) { solo.push(item); return; }
    let group = groups.find((entry) => entry.key === def.key);
    if (!group) { group = { key: def.key, label: def.label, items: [] }; groups.push(group); }
    group.items.push(item);
  });
  groups.sort((a, b) => NAV_GROUP_DEFS.findIndex((group) => group.key === a.key) - NAV_GROUP_DEFS.findIndex((group) => group.key === b.key));
  return { solo, groups };
}
