// V17.37 helpers extracted unchanged from LegacyHome.tsx for standalone modules.
// Printing uses the internal iframe required by QUALITY_GATES.md.
export function formatPeriodLabel(startDate: string | null | undefined, endDate: string | null | undefined): string {
  if (!startDate || !endDate) return "-";
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const coverMonth = end.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  const startLabel = start.toLocaleDateString("id-ID", { day: "numeric", month: "long" });
  const endLabel = end.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  return `${coverMonth} (${startLabel} - ${endLabel})`;
}

export function printIsolatedDocument(selector: string, title: string, orientation: "portrait" | "landscape" = "portrait") {
  const source = document.querySelector(selector);
  if (!source) return;
  const oldFrame = document.getElementById("armada-print-frame");
  oldFrame?.remove();
  const frame = document.createElement("iframe");
  frame.id = "armada-print-frame";
  frame.setAttribute("aria-hidden", "true");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "1px";
  frame.style.height = "1px";
  frame.style.border = "0";
  frame.style.opacity = "0";
  document.body.appendChild(frame);
  const printWindow = frame.contentWindow;
  const printDocument = frame.contentDocument;
  if (!printWindow || !printDocument) {
    frame.remove();
    window.alert("Dokumen cetak tidak dapat disiapkan.");
    return;
  }
  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"],style'))
    .map((node) => node.outerHTML).join("\n");
  const payrollAppendix = selector === ".payroll-management-report"
    ? document.querySelector(".payroll-attendance-print-source")?.innerHTML ?? ""
    : selector === ".payroll-accountability-report"
    ? document.querySelector(".payroll-accountability-print-source")?.innerHTML ?? ""
    : "";
  printDocument.open();
  printDocument.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>${styles}<style>
    @page{size:A4 ${orientation};margin:8mm}
    html,body{margin:0!important;padding:0!important;background:#fff!important}
    body>*{display:none!important}
    #print-root{display:block!important;width:100%!important}
    #print-root *{visibility:visible!important}
    #print-root button,#print-root .no-print{display:none!important}
    #print-root .payroll-zero-notes-print{display:block!important;margin:10px 0!important}
    #print-root article,#print-root .attendance-report-document{width:100%!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;box-shadow:none!important}
    #print-root .payroll-management-report{position:static!important;inset:auto!important;min-height:0!important}
    #print-root .payroll-accountability-report{position:static!important;inset:auto!important;min-height:0!important}
    #print-root .payroll-attendance-appendix{display:block!important;position:relative!important;clear:both!important;visibility:visible!important;break-before:page!important;page-break-before:always!important}
    #print-root .payroll-attendance-appendix *{visibility:visible!important}
    #print-root .payroll-accountability-attach-page{display:block!important;position:relative!important;clear:both!important;visibility:visible!important;break-before:page!important;page-break-before:always!important;padding-top:10mm}
    #print-root .payroll-accountability-attach-page *{visibility:visible!important}
    #print-root .payroll-accountability-attach-title{display:flex!important;position:relative!important;clear:both!important;visibility:visible!important;break-before:page!important;page-break-before:always!important}
    #print-root .payroll-accountability-attach-title *{visibility:visible!important}
    #print-root .payroll-accountability-attach-page-heading{margin:0 0 4mm!important;font-size:10pt!important;font-weight:700!important;color:#132238!important;text-align:center!important}
    #print-root .payroll-accountability-attach-page-grid{display:grid!important;grid-template-columns:repeat(3,1fr)!important;grid-template-rows:repeat(2,1fr)!important;gap:6mm!important;width:100%!important;height:172mm!important}
    #print-root .payroll-accountability-attach-page-cell{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;border:1px solid #d7dee6!important;border-radius:3mm!important;padding:4mm!important;overflow:hidden!important;height:100%!important;box-sizing:border-box!important}
    #print-root .payroll-accountability-attach-page-cell img{max-width:100%!important;max-height:130mm!important;width:auto!important;height:auto!important;object-fit:contain!important;display:block!important;margin:0 auto!important}
    #print-root .payroll-accountability-attach-page-cell embed{width:100%!important;height:130mm!important}
    #print-root .payroll-accountability-attach-page-cell p{margin:3mm 0 0!important;font-size:8pt!important;color:#555!important;text-align:center!important;max-width:100%!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
    #print-root table{width:100%!important}
    #print-root thead{display:table-header-group!important}
    #print-root tr{break-inside:avoid-page!important}
  </style></head><body><main id="print-root">${source.outerHTML}${payrollAppendix}</main></body></html>`);
  printDocument.close();
  const runPrint = () => {
    printWindow.focus();
    printWindow.print();
    window.setTimeout(() => frame.remove(), 1000);
  };
  if (printDocument.readyState === "complete") window.setTimeout(runPrint, 50);
  else frame.addEventListener("load", () => window.setTimeout(runPrint, 50), { once: true });
}

export function localDateKey(date:Date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`}
