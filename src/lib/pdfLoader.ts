// jsPDF di-bundle langsung ke dalam aplikasi (bukan dimuat dari CDN saat runtime).
// Sebelumnya pustaka ini dimuat dari cdn.jsdelivr.net secara dinamis; itu membuat
// semua fitur cetak PDF bergantung pada koneksi ke domain eksternal saat diklik --
// kalau CDN itu diblokir/gagal dijangkau oleh jaringan/browser pengguna (firewall
// kantor, ad-blocker, dll), tombol cetak akan macet tanpa pernah error karena event
// load/error dari elemen <script> tidak pernah terpicu. Dengan di-bundle, jsPDF ikut
// masuk ke berkas JS aplikasi sendiri sehingga tidak ada lagi permintaan jaringan
// terpisah saat tombol cetak diklik.
import { jsPDF } from "jspdf";

type JsPdfCtor = new (options?: Record<string, unknown>) => any;

export function loadJsPDF(): Promise<JsPdfCtor> {
  return Promise.resolve(jsPDF as unknown as JsPdfCtor);
}
