import QRCode from "qrcode";

// V17.37 whatsappUrl() unchanged: Indonesian numbers (0…, 62…, +62…, or a bare
// local number) become wa.me/62… links.
export function whatsappUrl(phone?: string | null) {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  const normalized = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("62")
      ? digits
      : `62${digits}`;
  return `https://wa.me/${normalized}`;
}

// V17 rendered this QR through api.qrserver.com, sending the employee's phone
// number to a third party. It is now generated locally (same 180 px, margin 4).
export function whatsappQrDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, { width: 180, margin: 4, errorCorrectionLevel: "M" });
}
