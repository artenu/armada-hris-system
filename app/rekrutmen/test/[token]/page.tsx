"use client";
import { lazy, Suspense } from "react";
import { useParams } from "next/navigation";

const CandidateTestForm = import.meta.env.VITE_STANDALONE_AUTH === "true"
  ? lazy(() => import("../../../../src/features/recruitment/CandidateTestForm"))
  : lazy(() => import("../../../../src/legacy/v17/CandidateTestForm"));

// Rute Next.js (dipakai saat dev/`vinext start`) untuk tautan pengerjaan
// Modul Test online oleh kandidat. Logika & tampilan sesungguhnya ada di
// src/features/recruitment/CandidateTestForm.tsx supaya bisa dipakai ulang oleh entry statis
// cPanel (cpanel/rekrutmen/test/main.tsx) yang tidak punya router Next.js.
export default function CandidateTestRoute() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : Array.isArray(params?.token) ? params.token[0] : "";
  return <Suspense fallback={<main className="auth-shell"><div className="auth-loading">Memuat modul tes</div></main>}><CandidateTestForm token={token} /></Suspense>;
}
