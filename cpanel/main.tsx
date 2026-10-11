// Entry point untuk build statis cPanel (lihat vite.cpanel.config.ts).
// Berbeda dari app/layout.tsx (metadata Next.js, tidak dipakai di build ini),
// file ini yang benar-benar me-mount aplikasi sebagai SPA React biasa.
import { createRoot } from "react-dom/client";
import Home from "../app/page";
import "../src/styles/globals.css";

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(<Home />);
}
