// Entry point statis untuk halaman publik "Biodata Calon Karyawan"
// (lihat vite.cpanel.config.ts - build multi-entri). Berbeda dari
// app/rekrutmen/biodata/[token]/page.tsx (rute Next.js/vinext, dipakai saat
// dev), file ini dipakai saat build produksi cPanel: di sana TIDAK ada
// router Next.js sama sekali (lihat cpanel/main.tsx), jadi token kandidat
// dibaca langsung dari window.location.pathname. Lihat .htaccess (folder
// public/) untuk aturan rewrite yang mengarahkan
// /rekrutmen/biodata/<token> ke file statis index.html di folder ini.
import { createRoot } from "react-dom/client";
import CandidateSelfFillForm from "../../../app/CandidateSelfFillForm";
import "../../../app/globals.css";

function tokenFromPath(): string {
  const parts = window.location.pathname.split("/").filter(Boolean);
  const last = parts[parts.length - 1] || "";
  // Kalau yang diminta persis "/rekrutmen/biodata/" (tanpa token) atau file
  // index.html itu sendiri, tidak ada token valid untuk diekstrak.
  if (last === "biodata" || last === "index.html") return "";
  return decodeURIComponent(last);
}

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(<CandidateSelfFillForm token={tokenFromPath()} />);
}
