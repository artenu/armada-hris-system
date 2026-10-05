import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const cpanelRoot = resolve(projectRoot, "cpanel");

export default defineConfig({
  root: cpanelRoot,
  publicDir: resolve(projectRoot, "public"),
  plugins: [react()],
  build: {
    outDir: resolve(projectRoot, "cpanel-dist"),
    emptyOutDir: true,
    rollupOptions: {
      // Build multi-halaman: SPA utama (index.html) + halaman publik terpisah
      // untuk tautan isi biodata mandiri kandidat rekrutmen (tidak boleh ikut
      // ter-bundle ke SPA utama karena diakses tanpa login - lihat
      // cpanel/rekrutmen/biodata/main.tsx). Struktur folder di sini sengaja
      // meniru struktur URL yang diinginkan supaya Vite menaruh hasil build-nya
      // di cpanel-dist/rekrutmen/biodata/index.html, lalu public/.htaccess
      // mengarahkan permintaan /rekrutmen/biodata/<token> ke sana.
      input: {
        main: resolve(cpanelRoot, "index.html"),
        rekrutmenBiodata: resolve(cpanelRoot, "rekrutmen/biodata/index.html"),
        rekrutmenTest: resolve(cpanelRoot, "rekrutmen/test/index.html"),
      },
    },
  },
});
