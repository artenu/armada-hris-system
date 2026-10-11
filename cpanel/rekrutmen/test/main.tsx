// Entry point statis untuk halaman publik "Modul Test Rekrutmen"
// (lihat vite.cpanel.config.ts - build multi-entri). Berbeda dari
// app/rekrutmen/test/[token]/page.tsx (rute Next.js/vinext, dipakai saat
// dev), file ini dipakai saat build produksi cPanel: di sana TIDAK ada
// router Next.js sama sekali (lihat cpanel/main.tsx), jadi token kandidat
// dibaca langsung dari window.location.pathname. Lihat .htaccess (folder
// public/) untuk aturan rewrite yang mengarahkan
// /rekrutmen/test/<token> ke file statis index.html di folder ini.
import { createRoot } from "react-dom/client";
import "../../../src/styles/globals.css";

function tokenFromPath(): string {
  const parts = window.location.pathname.split("/").filter(Boolean);
  const last = parts[parts.length - 1] || "";
  // Kalau yang diminta persis "/rekrutmen/test/" (tanpa token) atau file
  // index.html itu sendiri, tidak ada token valid untuk diekstrak.
  if (last === "test" || last === "index.html") return "";
  return decodeURIComponent(last);
}

// Standalone (Node API) builds load the token-scoped form; the legacy Supabase
// form stays only for the feature-gated legacy build.
const form = import.meta.env.VITE_STANDALONE_AUTH === "true"
  ? import("../../../src/features/recruitment/CandidateTestForm")
  : import("../../../src/legacy/v17/CandidateTestForm");

const container = document.getElementById("root");
if (container) {
  void form.then(({ default: CandidateTestForm }) =>
    createRoot(container).render(<CandidateTestForm token={tokenFromPath()} />));
}
