"use client";
import { useParams } from "next/navigation";
import LegacyCandidateTestForm from "../../../CandidateTestForm";
import StandaloneCandidateTestForm from "../../../recruitment/CandidateTestForm";

const CandidateTestForm = import.meta.env?.VITE_STANDALONE_AUTH === "true" ? StandaloneCandidateTestForm : LegacyCandidateTestForm;

// Rute Next.js (dipakai saat dev/`vinext start`) untuk tautan pengerjaan
// Modul Test online oleh kandidat. Logika & tampilan sesungguhnya ada di
// app/CandidateTestForm.tsx supaya bisa dipakai ulang oleh entry statis
// cPanel (cpanel/rekrutmen/test/main.tsx) yang tidak punya router Next.js.
export default function CandidateTestRoute() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : Array.isArray(params?.token) ? params.token[0] : "";
  return <CandidateTestForm token={token} />;
}
