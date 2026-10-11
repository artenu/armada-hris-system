// Helper kecil untuk input angka bertitik-ribuan (mis. field gaji), dipakai
// bersama oleh BiodataPanel (app/RecruitmentModule.tsx, sisi HCGA) dan
// CandidateSelfFillForm.tsx (sisi kandidat) supaya pengalaman mengetik nilai
// Rupiah konsisten dengan pola tampilan uang yang sudah ada di aplikasi
// (mis. Intl.NumberFormat("id-ID") pada helper money()).

// Ubah string digit mentah ("5000000") menjadi tampilan bertitik-ribuan
// ("5.000.000"). Karakter non-digit dibuang, jadi aman dipanggil langsung
// dari event.target.value tiap kali user mengetik.
export function formatThousands(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// Kebalikannya: dari tampilan bertitik-ribuan ke digit mentah, untuk disimpan
// ke state / dikirim sebagai Number ke RPC.
export function unformatThousands(display: string): string {
  return display.replace(/[^0-9]/g, "");
}
