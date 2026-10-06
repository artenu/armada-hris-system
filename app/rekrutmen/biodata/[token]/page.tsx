"use client";
import { useParams } from "next/navigation";
import LegacyCandidateSelfFillForm from "../../../CandidateSelfFillForm";
import StandaloneCandidateSelfFillForm from "../../../recruitment/CandidateSelfFillForm";

const CandidateSelfFillForm = import.meta.env?.VITE_STANDALONE_AUTH === "true" ? StandaloneCandidateSelfFillForm : LegacyCandidateSelfFillForm;

// Rute Next.js (dipakai saat dev/`vinext start`) untuk tautan isi biodata
// mandiri kandidat. Logika & tampilan sesungguhnya ada di
// app/CandidateSelfFillForm.tsx supaya bisa dipakai ulang oleh entry statis
// cPanel (cpanel/rekrutmen/biodata/main.tsx) yang tidak punya router Next.js.
export default function CandidateSelfFillRoute() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : Array.isArray(params?.token) ? params.token[0] : "";
  return <CandidateSelfFillForm token={token} />;
}
