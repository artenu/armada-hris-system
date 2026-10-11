"use client";
import { useRef } from "react";

export default function PdfBiodataViewer({
  title,
  blobUrl,
  fileName,
  onClose,
}: {
  title: string;
  blobUrl: string;
  fileName: string;
  onClose: () => void;
}) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  function printFile() {
    // Printing through the embedded PDF viewer's own window prints the PDF
    // document itself (native print-preview of the file), not the page
    // that hosts this modal.
    const win = frameRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    } else {
      window.open(blobUrl, "_blank")?.print();
    }
  }

  return (
    <div className="fleet-modal-overlay" onClick={onClose}>
      <div className="pdf-viewer-modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <div className="pdf-viewer-actions">
            <a href={blobUrl} download={fileName} className="outline-action">
              Unduh PDF
            </a>
            <button type="button" className="primary-action" onClick={printFile}>
              Cetak
            </button>
            <button type="button" className="pdf-viewer-close" onClick={onClose} aria-label="Tutup">
              ×
            </button>
          </div>
        </header>
        <iframe ref={frameRef} src={`${blobUrl}#view=FitH`} title={title} className="pdf-viewer-frame" />
      </div>
    </div>
  );
}
