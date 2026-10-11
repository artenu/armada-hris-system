"use client";
import { lazy, Suspense } from "react";
import { useParams } from "next/navigation";

const CandidateSelfFillForm = import.meta.env.VITE_STANDALONE_AUTH === "true"
  ? lazy(() => import("../../../../src/features/recruitment/CandidateSelfFillForm"))
  : lazy(() => import("../../../../src/legacy/v17/CandidateSelfFillForm"));

// Rute Next.js (dipakai saat dev/`vinext start`) untuk tautan isi biodata
// mandiri kandidat. Logika & tampilan sesungguhnya ada di
// src/features/recruitment/CandidateSelfFillForm.tsx supaya bisa dipakai ulang oleh entry statis
// cPanel (cpanel/rekrutmen/biodata/main.tsx) yang tidak punya router Next.js.
export default function CandidateSelfFillRoute() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : Array.isArray(params?.token) ? params.token[0] : "";
  return <Suspense fallback={<main className="auth-shell"><div className="auth-loading">Memuat formulir</div></main>}><CandidateSelfFillForm token={token} /></Suspense>;
}
