// Lazy-loads Chart.js UMD from CDN on first use, so no build-time dependency is required.
const CHARTJS_CDN_URL = "https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js";

type ChartCtor = new (ctx: unknown, config: Record<string, unknown>) => { destroy: () => void };

let loadPromise: Promise<ChartCtor> | null = null;

export function loadChartJs(): Promise<ChartCtor> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Grafik hanya bisa dibuat di browser."));
  }
  const w = window as unknown as { Chart?: ChartCtor };
  if (w.Chart) return Promise.resolve(w.Chart);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${CHARTJS_CDN_URL}"]`);
    const onReady = () => {
      const lib = (window as unknown as { Chart?: ChartCtor }).Chart;
      if (lib) resolve(lib);
      else reject(new Error("Gagal memuat pustaka grafik."));
    };
    if (existing) {
      if ((window as unknown as { Chart?: unknown }).Chart) onReady();
      else existing.addEventListener("load", onReady);
      existing.addEventListener("error", () => reject(new Error("Gagal memuat pustaka grafik dari CDN.")));
      return;
    }
    const script = document.createElement("script");
    script.src = CHARTJS_CDN_URL;
    script.async = true;
    script.onload = onReady;
    script.onerror = () => reject(new Error("Gagal memuat pustaka grafik dari CDN. Periksa koneksi internet."));
    document.head.appendChild(script);
  });

  return loadPromise;
}
