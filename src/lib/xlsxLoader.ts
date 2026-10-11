// Lazy-loads SheetJS (xlsx) from CDN on first use, so no build-time dependency is required.
// Shares the same global (window.XLSX) and CDN URL already used by page.tsx's legacy XLS import
// parser, so if either one has already loaded the script, the other reuses it for free.
const XLSX_CDN_URL = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";

export type XlsxLib = {
  utils: {
    aoa_to_sheet: (data: unknown[][]) => unknown;
    book_new: () => unknown;
    book_append_sheet: (wb: unknown, ws: unknown, name?: string) => void;
    sheet_to_json: (sheet: unknown, options: Record<string, unknown>) => unknown[][];
  };
  writeFile: (wb: unknown, filename: string) => void;
  read: (data: ArrayBuffer, options: Record<string, unknown>) => { SheetNames: string[]; Sheets: Record<string, unknown> };
};

let loadPromise: Promise<XlsxLib> | null = null;

export function loadXlsxLib(): Promise<XlsxLib> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Excel hanya bisa dibuat di browser."));
  }
  const w = window as unknown as { XLSX?: XlsxLib };
  if (w.XLSX) return Promise.resolve(w.XLSX);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-armada-xls]') || document.querySelector<HTMLScriptElement>(`script[src="${XLSX_CDN_URL}"]`);
    const onReady = () => {
      const lib = (window as unknown as { XLSX?: XlsxLib }).XLSX;
      if (lib) resolve(lib);
      else reject(new Error("Gagal memuat pustaka Excel."));
    };
    if (existing) {
      if ((window as unknown as { XLSX?: unknown }).XLSX) onReady();
      else existing.addEventListener("load", onReady, { once: true });
      existing.addEventListener("error", () => reject(new Error("Gagal memuat pustaka Excel dari CDN.")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = XLSX_CDN_URL;
    script.dataset.armadaXls = "true";
    script.async = true;
    script.onload = onReady;
    script.onerror = () => reject(new Error("Gagal memuat pustaka Excel dari CDN. Periksa koneksi internet."));
    document.head.appendChild(script);
  });

  return loadPromise;
}
