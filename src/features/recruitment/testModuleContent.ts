// Bank konten Modul Test rekrutmen -- HANYA teks soal & pilihan jawaban.
// SENGAJA TIDAK menyertakan kunci jawaban (field `ans`) untuk modul GCA & STA --
// penilaian objektif (GCA/STA) SELALU dihitung di server lewat RPC
// `submit_candidate_test_session_module` -> `score_hcga_recruitment_test`
// (V19, 25 Sep 2026 -- sebelumnya `submit_candidate_test_assignment`, diganti
// saat arsitektur tautan tunggal per kandidat diperkenalkan, lihat migration
// 20260925150000_recruitment_test_unified_session_v19.sql), supaya kandidat
// tidak bisa membaca kunci jawaban lewat DevTools/bundle JS di browser (ini
// memperbaiki kelemahan yang ditemukan pada audit HR_Test_Suite.html lama,
// yang menghitung skor sepenuhnya di sisi klien).
//
// PENTING: id/urutan/isi di file ini harus SAMA PERSIS dengan konten yang
// di-embed di migration `20260923120000_recruitment_test_module_v18.sql`
// (fungsi score_hcga_recruitment_test). Jangan ubah salah satu tanpa
// mengubah yang lain.

export type ModuleKey = "eq" | "gca" | "wpi" | "sta" | "pauli";

export type ModuleKind = "likert" | "mcq" | "forced" | "subtests" | "pauli";

export interface ModuleDef {
  key: ModuleKey;
  label: string;
  kind: ModuleKind;
  durationLabel: string;
}

export const MODULE_ORDER: ModuleKey[] = ["eq", "gca", "wpi", "sta", "pauli"];

export const MODULE_DEFS: Record<ModuleKey, ModuleDef> = {
  eq: { key: "eq", label: "EQ (Kecerdasan Emosional)", kind: "likert", durationLabel: "40 pernyataan · ±8-10 menit" },
  gca: { key: "gca", label: "Tes Kemampuan Umum (Armada)", kind: "mcq", durationLabel: "21 soal · ±20 menit" },
  wpi: { key: "wpi", label: "Inventori Preferensi Kerja (Armada)", kind: "forced", durationLabel: "16 pasang pernyataan · ±10 menit" },
  sta: { key: "sta", label: "Tes Struktur Kemampuan Berpikir (Armada)", kind: "subtests", durationLabel: "3 subtes · ±15 menit" },
  pauli: { key: "pauli", label: "Tes Pauli (Konsentrasi & Ketelitian)", kind: "pauli", durationLabel: "40 baris · 1.160 pasangan angka" },
};

// Must match v_pauli_base and the row/column formula in migration 034.
export const PAULI_BASE = [3, 8, 6, 2, 9, 4, 7, 1, 5, 8, 3, 6, 2, 9, 4, 7, 5, 8, 1, 3, 6, 9, 2, 4, 7, 5, 3, 8, 6, 1, 9, 4, 2, 7, 5] as const;
export const PAULI_ROWS = 40;
export function pauliDigits(row: number): number[] {
  return Array.from({ length: 30 }, (_, col) => PAULI_BASE[(row * 7 + col * 4) % PAULI_BASE.length]);
}

export const EQ_LIKERT_LABELS = ["Sangat Tidak Setuju", "Tidak Setuju", "Netral", "Setuju", "Sangat Setuju"];

// ---- EQ: hanya teks pernyataan (tanpa reverse/domain -- tidak relevan untuk
// tampilan, dan penilaian selalu di server) ----
export const EQ_ITEMS: { id: number; q: string }[] = [
  { id: 1, q: "Saya mampu mengenali perasaan saya sendiri saat sedang marah atau kecewa." },
  { id: 2, q: "Saya sering bereaksi secara impulsif tanpa memikirkan akibatnya." },
  { id: 3, q: "Saya dapat tetap tenang ketika menghadapi situasi yang menekan." },
  { id: 4, q: "Saya kesulitan memahami apa yang orang lain rasakan." },
  { id: 5, q: "Saya mampu memotivasi diri sendiri meski sedang menghadapi kegagalan." },
  { id: 6, q: "Saya mudah tersinggung oleh kritik yang diberikan rekan kerja." },
  { id: 7, q: "Saya dapat mendengarkan keluhan orang lain tanpa langsung menghakimi." },
  { id: 8, q: "Saya cenderung menyimpan kemarahan dan meluapkannya di kemudian hari." },
  { id: 9, q: "Saya menyadari bagaimana suasana hati saya memengaruhi pekerjaan saya." },
  { id: 10, q: "Saya kesulitan mengendalikan emosi ketika sedang stres." },
  { id: 11, q: "Saya dapat membaca bahasa tubuh dan ekspresi wajah orang lain dengan baik." },
  { id: 12, q: "Saya sering menyalahkan orang lain ketika sesuatu berjalan tidak sesuai rencana." },
  { id: 13, q: "Saya berusaha memahami sudut pandang orang lain sebelum merespons." },
  { id: 14, q: "Saya merasa sulit untuk meminta maaf meskipun saya yang bersalah." },
  { id: 15, q: "Saya mampu menjaga hubungan baik dengan rekan kerja meski ada perbedaan pendapat." },
  { id: 16, q: "Saya mudah merasa cemburu atau tersaingi oleh keberhasilan orang lain." },
  { id: 17, q: "Saya dapat memberikan kritik secara konstruktif tanpa menyakiti perasaan orang lain." },
  { id: 18, q: "Saya cenderung menghindar dari konflik daripada menyelesaikannya." },
  { id: 19, q: "Saya merasa nyaman bekerja dalam tim yang beranggotakan banyak orang." },
  { id: 20, q: "Saya sulit menerima pendapat yang berbeda dari pendapat saya." },
  { id: 21, q: "Saya dapat mengontrol nada bicara saya meski sedang kesal." },
  { id: 22, q: "Saya sering merasa cemas berlebihan terhadap hal-hal yang belum terjadi." },
  { id: 23, q: "Saya mampu memberi semangat kepada rekan yang sedang mengalami kesulitan." },
  { id: 24, q: "Saya merasa terganggu jika rencana saya berubah secara tiba-tiba." },
  { id: 25, q: "Saya dapat mengakui kesalahan saya secara terbuka di depan tim." },
  { id: 26, q: "Saya cenderung diam dan menarik diri ketika menghadapi tekanan." },
  { id: 27, q: "Saya berusaha mencari solusi saat berselisih paham dengan rekan kerja." },
  { id: 28, q: "Saya merasa sulit untuk mempercayai orang lain dalam tim." },
  { id: 29, q: "Saya dapat merasakan empati ketika rekan kerja sedang berduka." },
  { id: 30, q: "Saya sering merasa tidak sabar menunggu hasil dari suatu pekerjaan." },
  { id: 31, q: "Saya dapat menerima feedback negatif sebagai bahan untuk berkembang." },
  { id: 32, q: "Saya mudah merasa putus asa saat menghadapi tantangan besar." },
  { id: 33, q: "Saya berusaha menjaga sikap profesional meski sedang memiliki masalah pribadi." },
  { id: 34, q: "Saya sulit memaafkan rekan kerja yang pernah mengecewakan saya." },
  { id: 35, q: "Saya mampu menyesuaikan cara berkomunikasi sesuai dengan lawan bicara." },
  { id: 36, q: "Saya merasa kewalahan ketika menghadapi banyak tugas dalam waktu bersamaan." },
  { id: 37, q: "Saya percaya bahwa kegagalan adalah bagian dari proses belajar." },
  { id: 38, q: "Saya cenderung bersikap defensif ketika ditanya tentang pekerjaan saya." },
  { id: 39, q: "Saya dapat tetap fokus bekerja meski lingkungan sekitar ramai atau penuh tekanan." },
  { id: 40, q: "Saya sering merasa tidak dihargai meski sudah berusaha maksimal." },
];

// ---- GCA: teks soal + pilihan + label kategori (kategori BUKAN kunci jawaban,
// aman ditampilkan sebagai label bagian soal) -- TANPA field `ans` ----
export const GCA_CAT_LABEL: Record<string, string> = { V: "Verbal", N: "Numerik", L: "Logika" };
export const GCA_ITEMS: { id: number; cat: string; q: string; opts: string[] }[] = [
  { id: 1, cat: "V", q: 'Sinonim dari kata "CERMAT" adalah:', opts: ["Ceroboh", "Teliti", "Lambat", "Malas"] },
  { id: 2, cat: "V", q: 'Antonim dari kata "MAJU" adalah:', opts: ["Cepat", "Mundur", "Tinggi", "Kuat"] },
  { id: 3, cat: "V", q: "BUKU berhubungan dengan MEMBACA, sebagaimana PENSIL berhubungan dengan:", opts: ["Menulis", "Menghapus", "Meraut", "Menggambar saja"] },
  { id: 4, cat: "V", q: 'Sinonim dari kata "EFISIEN" adalah:', opts: ["Boros", "Hemat", "Rumit", "Lambat"] },
  { id: 5, cat: "V", q: 'Antonim dari kata "TERBUKA" adalah:', opts: ["Transparan", "Jujur", "Tertutup", "Jelas"] },
  { id: 6, cat: "V", q: 'Kata yang paling tepat melengkapi kalimat: "Sebagai staf HCGA, ia harus menjaga ___ data karyawan."', opts: ["kerahasiaan", "kecepatan", "keindahan", "kepopuleran"] },
  { id: 7, cat: "V", q: 'Sinonim dari kata "KOMPETEN" adalah:', opts: ["Cakap", "Baru", "Ramah", "Santai"] },
  { id: 8, cat: "N", q: "12 + 27 = ?", opts: ["37", "39", "41", "29"] },
  { id: 9, cat: "N", q: "8 × 7 = ?", opts: ["54", "56", "58", "64"] },
  { id: 10, cat: "N", q: "Harga barang Rp150.000 didiskon 20%. Harga setelah diskon adalah:", opts: ["Rp100.000", "Rp120.000", "Rp130.000", "Rp135.000"] },
  { id: 11, cat: "N", q: "144 ÷ 12 = ?", opts: ["10", "11", "12", "14"] },
  { id: 12, cat: "N", q: "Sebuah truk menempuh 240 km dalam 4 jam. Kecepatan rata-ratanya adalah:", opts: ["50 km/jam", "55 km/jam", "60 km/jam", "65 km/jam"] },
  { id: 13, cat: "N", q: "15% dari 200 adalah:", opts: ["20", "25", "30", "35"] },
  { id: 14, cat: "N", q: "Jika 1 lusin = 12 buah, maka 3,5 lusin sama dengan:", opts: ["36", "40", "42", "45"] },
  { id: 15, cat: "L", q: "Lanjutkan deret: 2, 4, 6, 8, __", opts: ["9", "10", "12", "14"] },
  { id: 16, cat: "L", q: "Lanjutkan deret: 3, 6, 12, 24, __", opts: ["30", "36", "48", "60"] },
  { id: 17, cat: "L", q: "Lanjutkan deret: 1, 4, 9, 16, __", opts: ["20", "24", "25", "28"] },
  { id: 18, cat: "L", q: "Lanjutkan deret: 20, 17, 14, 11, __", opts: ["9", "8", "7", "10"] },
  { id: 19, cat: "L", q: "Lanjutkan deret: 1, 1, 2, 3, 5, __", opts: ["6", "7", "8", "9"] },
  { id: 20, cat: "L", q: "Semua kucing adalah hewan. Sebagian hewan adalah mamalia berkaki empat. Apakah semua kucing PASTI mamalia berkaki empat?", opts: ["Ya, pasti", "Tidak bisa dipastikan", "Tidak mungkin", "Semua kucing bukan hewan"] },
  { id: 21, cat: "L", q: "Ani duduk di sebelah kiri Budi, dan Budi duduk di sebelah kiri Citra. Siapa yang duduk paling kanan?", opts: ["Ani", "Budi", "Citra", "Tidak bisa ditentukan"] },
];

// ---- WPI: pasangan pernyataan forced-choice (ipsatif, tidak ada jawaban
// benar/salah -- aman menyertakan dimensi untuk keperluan lain jika perlu,
// tapi tidak dipakai untuk menghitung skor di klien) ----
export const WPI_PAIRS: { id: number; a: { text: string }; b: { text: string } }[] = [
  { id: 1, a: { text: "Saya suka memastikan setiap detail pekerjaan sudah benar sebelum melanjutkan." }, b: { text: "Saya lebih suka bergerak cepat lalu menyempurnakan sambil berjalan." } },
  { id: 2, a: { text: "Saya senang mengambil alih dan mengarahkan saat kelompok belum punya rencana jelas." }, b: { text: "Saya senang berkontribusi mendukung arahan yang sudah disepakati kelompok." } },
  { id: 3, a: { text: "Saya mudah memulai obrolan dengan orang yang baru saya kenal." }, b: { text: "Saya tetap tenang meski situasi kerja sedang penuh tekanan." } },
  { id: 4, a: { text: "Saya lebih nyaman mengikuti prosedur yang sudah baku." }, b: { text: "Saya lebih nyaman mencari cara sendiri asal target tercapai." } },
  { id: 5, a: { text: "Saya suka menyusun daftar dan jadwal yang rapi sebelum memulai pekerjaan." }, b: { text: "Saya suka berdiskusi dengan banyak orang sebelum memutuskan sesuatu." } },
  { id: 6, a: { text: "Saya lebih senang menyelesaikan pekerjaan bersama tim dibanding sendirian." }, b: { text: "Saya lebih senang menjadi orang yang menentukan arah bagi tim." } },
  { id: 7, a: { text: "Saya suka bekerja dengan ritme cepat dan menangani banyak hal sekaligus." }, b: { text: "Saya suka bekerja dengan langkah-langkah yang sudah ditentukan dengan jelas." } },
  { id: 8, a: { text: "Saya tidak mudah terpancing emosi saat dikritik di depan orang lain." }, b: { text: "Saya terus mendorong diri sampai target pekerjaan tercapai." } },
  { id: 9, a: { text: "Saya merasa berenergi setelah bertemu banyak orang baru." }, b: { text: "Saya merasa nyaman saat semua berkas dan data tersusun rapi." } },
  { id: 10, a: { text: "Saya lebih suka menjadi orang pertama yang mengusulkan ide baru." }, b: { text: "Saya lebih suka mempertimbangkan matang-matang sebelum bertindak." } },
  { id: 11, a: { text: "Bagi saya, hasil akhir lebih penting daripada cara mencapainya." }, b: { text: "Bagi saya, kekompakan tim lebih penting daripada siapa yang paling menonjol." } },
  { id: 12, a: { text: "Saya merasa lebih aman saat semua langkah kerja sudah diatur perusahaan." }, b: { text: "Saya merasa lebih hidup saat pekerjaan menuntut kecepatan tinggi." } },
  { id: 13, a: { text: "Saya lebih teliti memeriksa ulang pekerjaan dibanding buru-buru menyelesaikannya." }, b: { text: "Saya lebih memilih segera bertindak dan memimpin proses penyelesaiannya." } },
  { id: 14, a: { text: "Saya bisa tetap fokus bekerja meski suasana sekitar sedang tegang." }, b: { text: "Saya bisa mencairkan suasana saat rekan kerja sedang tegang." } },
  { id: 15, a: { text: "Saya senang menetapkan target pribadi yang menantang untuk diri sendiri." }, b: { text: "Saya senang saat aturan dan tanggung jawab kerja sudah jelas dari awal." } },
  { id: 16, a: { text: "Saya lebih memilih berdiskusi dulu dengan tim sebelum mengambil keputusan penting." }, b: { text: "Saya lebih memilih segera memutuskan supaya pekerjaan tidak tertunda." } },
];

// ---- STA: 3 subtes, teks soal + pilihan saja (TANPA field `ans`) ----
export const STA_SUBTESTS: { key: string; label: string; items: { id: number; q: string; opts: string[] }[] }[] = [
  {
    key: "ANL", label: "Analogi Verbal", items: [
      { id: 1, q: "PANAS : DINGIN = TINGGI : ?", opts: ["Besar", "Rendah", "Jauh", "Kuat"] },
      { id: 2, q: "DOKTER : RUMAH SAKIT = GURU : ?", opts: ["Sekolah", "Buku", "Papan Tulis", "Murid"] },
      { id: 3, q: "AIR : BASAH = API : ?", opts: ["Terang", "Panas", "Asap", "Merah"] },
      { id: 4, q: "KUNCI : PINTU = KATA SANDI : ?", opts: ["Komputer", "Akun", "Internet", "Layar"] },
      { id: 5, q: "BURUNG : TERBANG = IKAN : ?", opts: ["Air", "Berenang", "Insang", "Laut"] },
      { id: 6, q: "PETANI : SAWAH = NELAYAN : ?", opts: ["Perahu", "Laut", "Ikan", "Jaring"] },
    ],
  },
  {
    key: "NUM", label: "Deret Angka", items: [
      { id: 1, q: "5, 10, 15, 20, __", opts: ["22", "24", "25", "30"] },
      { id: 2, q: "2, 6, 18, 54, __", opts: ["108", "150", "162", "180"] },
      { id: 3, q: "100, 90, 81, 73, __", opts: ["64", "65", "66", "68"] },
      { id: 4, q: "1, 2, 4, 7, 11, __", opts: ["14", "15", "16", "17"] },
      { id: 5, q: "3, 9, 27, 81, __", opts: ["162", "243", "324", "729"] },
      { id: 6, q: "10, 8, 11, 9, 12, __", opts: ["9", "10", "13", "14"] },
    ],
  },
  {
    key: "KLS", label: "Klasifikasi Kata", items: [
      { id: 1, q: "Manakah yang TIDAK sekelompok dengan yang lain?", opts: ["Apel", "Jeruk", "Wortel", "Mangga"] },
      { id: 2, q: "Manakah yang TIDAK sekelompok dengan yang lain?", opts: ["Kereta", "Pesawat", "Sepeda", "Meja"] },
      { id: 3, q: "Manakah yang TIDAK sekelompok dengan yang lain?", opts: ["Senin", "Selasa", "Januari", "Rabu"] },
      { id: 4, q: "Manakah yang TIDAK sekelompok dengan yang lain?", opts: ["Gitar", "Piano", "Biola", "Kamera"] },
      { id: 5, q: "Manakah yang TIDAK sekelompok dengan yang lain?", opts: ["Kucing", "Anjing", "Ular", "Kelinci"] },
      { id: 6, q: "Manakah yang TIDAK sekelompok dengan yang lain?", opts: ["Dokter", "Perawat", "Guru", "Bidan"] },
    ],
  },
];

// ---- Normalisasi jadi satu daftar "langkah" datar, dipakai oleh runner
// (satu komponen untuk semua jenis modul: likert/mcq/forced/subtests) ----
export type RunnerStep =
  | { stepId: string; kind: "likert"; text: string }
  | { stepId: string; kind: "mcq"; text: string; opts: string[]; sectionLabel?: string }
  | { stepId: string; kind: "forced"; aText: string; bText: string }
  | { stepId: string; kind: "pauli"; row: number; digits: number[] };

export function itemsForModule(moduleKey: ModuleKey): RunnerStep[] {
  if (moduleKey === "eq") {
    return EQ_ITEMS.map((q) => ({ stepId: `eq-${q.id}`, kind: "likert" as const, text: q.q }));
  }
  if (moduleKey === "gca") {
    return GCA_ITEMS.map((q) => ({ stepId: `gca-${q.id}`, kind: "mcq" as const, text: q.q, opts: q.opts, sectionLabel: GCA_CAT_LABEL[q.cat] }));
  }
  if (moduleKey === "wpi") {
    return WPI_PAIRS.map((p) => ({ stepId: `wpi-${p.id}`, kind: "forced" as const, aText: p.a.text, bText: p.b.text }));
  }
  if (moduleKey === "sta") {
    const out: RunnerStep[] = [];
    STA_SUBTESTS.forEach((sub) => {
      sub.items.forEach((q) => {
        out.push({ stepId: `sta-${sub.key}-${q.id}`, kind: "mcq" as const, text: q.q, opts: q.opts, sectionLabel: sub.label });
      });
    });
    return out;
  }
  if (moduleKey === "pauli") {
    return Array.from({ length: PAULI_ROWS }, (_, row) => ({ stepId: `pauli-${row}`, kind: "pauli" as const, row, digits: pauliDigits(row) }));
  }
  return [];
}

export function instructionForKind(kind: ModuleKind): string {
  if (kind === "likert") return "jawab sesuai kondisi Anda sehari-hari, tidak ada jawaban benar/salah";
  if (kind === "forced") return "pilih satu dari tiap pasang pernyataan yang paling menggambarkan diri Anda, tidak ada jawaban benar/salah";
  if (kind === "pauli") return "jumlahkan setiap dua angka yang berdampingan dan isi angka satuan hasilnya";
  return "kerjakan sendiri tanpa bantuan, sebisa mungkin dalam waktu yang tersedia";
}
