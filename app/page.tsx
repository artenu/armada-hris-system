"use client";

import { lazy, Suspense } from "react";
import StandaloneAuthShell from "../src/layouts/StandaloneAuthShell";
import "../src/styles/v1466.css";

// LegacyHome owns the untouched V17.37 Supabase paths. Do not evaluate it in
// standalone mode: even an unused top-level Supabase client can refresh a session.
const LegacyHome = import.meta.env.VITE_STANDALONE_AUTH === "true" ? null : lazy(() => import("../src/legacy/v17/LegacyHome"));

export default function Home() {
  return import.meta.env.VITE_STANDALONE_AUTH === "true"
    ? <StandaloneAuthShell />
    : LegacyHome && <Suspense fallback={<main className="auth-shell"><div className="auth-loading">Memeriksa akses aman</div></main>}><LegacyHome /></Suspense>;
}
