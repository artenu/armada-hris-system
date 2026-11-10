"use client";
import { useEffect, useMemo, useState } from "react";
import { candidatePublicApi } from "./api/recruitment.ts";
import {
  MODULE_DEFS,
  EQ_LIKERT_LABELS,
  itemsForModule,
  type ModuleKey,
} from "./testModuleContent";

// ============================================================
// Halaman pengerjaan Modul Test online oleh kandidat, tanpa login.
//
// V19 (25 Sep 2026, permintaan user): SATU tautan/token per kandidat yang
// mencakup SEMUA modul online yang ditugaskan -- kandidat mengerjakannya
// BERURUTAN (Modul 1 -> Modul 2 -> ... -> selesai) dalam satu sesi
// berkelanjutan, MENGGANTIKAN desain V17.17 (satu token per assignment,
// candidat harus dikirimi tautan terpisah untuk tiap modul). `token` yang
// diterima komponen ini sekarang adalah token SESI (disimpan di
// hcga_recruitment_candidates.test_session_token), bukan lagi token
// assignment individual -- lihat migration
// 20260925150000_recruitment_test_unified_session_v19.sql.
//
// RPC yang dipakai (semua SECURITY DEFINER, dieksekusi role anon):
//   - get_candidate_test_session(token) -> ringkasan modul (selesai+menunggu)
//     + next_module_key.
//   - get_candidate_test_session_module(token, module_key) -> konten 1 modul
//     aktif (validasi ulang bahwa modul itu memang menunggu untuk kandidat
//     pemilik token -- kandidat tidak bisa "loncat" ke modul yang bukan
//     miliknya atau yang sudah selesai).
//   - submit_candidate_test_session_module(token, module_key, answers) ->
//     skor dihitung SERVER-SIDE (score_hcga_recruitment_test, tidak berubah
//     dari V18), lalu mengembalikan next_module_key supaya halaman ini bisa
//     lanjut otomatis ke modul berikutnya tanpa tautan/reload baru.
//
// Dipakai lewat 2 jalur build (komponen ini murni terima `token` sebagai
// prop, TIDAK boleh memakai API khusus Next.js):
//   1. app/rekrutmen/test/[token]/page.tsx - rute Next.js (useParams()).
//   2. cpanel/rekrutmen/test/main.tsx - entry statis cPanel, token dibaca
//      dari window.location.pathname.
//
// PENTING soal keamanan skor: jawaban kandidat dikirim APA ADANYA ke server,
// skor dihitung di server. Komponen ini TIDAK menghitung skor sendiri dan
// TIDAK memuat kunci jawaban sama sekali (lihat testModuleContent.ts).
// ============================================================

type Phase = "loading" | "invalid" | "overview" | "running" | "advancing" | "submitting" | "success" | "submit_error";

type Answers = Record<string, number | string>;
type SessionModuleInfo = { module_key: ModuleKey; test_type: string; status: "menunggu" | "selesai" };

export default function CandidateTestForm({ token }: { token: string }) {
  // Anonymous, token-scoped Node API; scoring stays in PostgreSQL.
  const api = useMemo(() => candidatePublicApi(token), [token]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [candidateName, setCandidateName] = useState("");
  const [sessionModules, setSessionModules] = useState<SessionModuleInfo[]>([]);
  const [moduleKey, setModuleKey] = useState<ModuleKey | null>(null);
  const [moduleTestType, setModuleTestType] = useState("");
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [submitError, setSubmitError] = useState("");

  async function loadSessionSummary() {
    const { data, error } = await api.testSession();
    if (error) {
      setPhase("invalid");
      setErrorMsg(error.message || "Tautan tidak valid atau sudah kedaluwarsa.");
      return null;
    }
    const payload = data as { candidate_name?: string; modules?: SessionModuleInfo[]; next_module_key?: ModuleKey | null } | null;
    setCandidateName(payload?.candidate_name || "");
    setSessionModules(payload?.modules || []);
    return payload || null;
  }

  useEffect(() => {
    if (!token) { setPhase("invalid"); setErrorMsg("Tautan tidak lengkap."); return; }
    let active = true;
    (async () => {
      const payload = await loadSessionSummary();
      if (!active || !payload) return;
      if (!payload.next_module_key) {
        // Semua modul dalam sesi ini sudah selesai (mis. kandidat membuka
        // ulang tautan setelah semua test diselesaikan sebelumnya).
        setPhase("success");
        return;
      }
      setPhase("overview");
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function loadModule(key: ModuleKey) {
    const { data, error } = await api.testModule(key);
    if (error) {
      setPhase("invalid");
      setErrorMsg(error.message || "Tautan tidak valid atau sudah kedaluwarsa.");
      return;
    }
    const payload = data as { candidate_name?: string; module_key?: ModuleKey; test_type?: string } | null;
    const mk = payload?.module_key;
    if (!mk || !MODULE_DEFS[mk]) {
      setPhase("invalid");
      setErrorMsg("Modul test pada tautan ini tidak dikenali. Hubungi tim HCGA.");
      return;
    }
    setModuleKey(mk);
    setModuleTestType(payload?.test_type || MODULE_DEFS[mk].label);
    setIdx(0);
    setAnswers({});
    setPhase("running");
  }

  const steps = useMemo(() => (moduleKey ? itemsForModule(moduleKey) : []), [moduleKey]);
  const mdef = moduleKey ? MODULE_DEFS[moduleKey] : null;
  const currentStep = steps[idx];
  const answeredCount = Object.keys(answers).length;

  const doneCount = sessionModules.filter((m) => m.status === "selesai").length;
  const totalCount = sessionModules.length;
  const currentModulePosition = moduleKey ? sessionModules.findIndex((m) => m.module_key === moduleKey) + 1 : 0;

  async function finishAndSubmit(finalAnswers: Answers) {
    if (!moduleKey) return;
    setPhase("submitting");
    const { data, error } = await api.submitTestModule(moduleKey, finalAnswers);
    if (error) {
      setSubmitError(error.message || "Gagal mengirim jawaban. Coba lagi.");
      setPhase("submit_error");
      return;
    }
    const payload = data as { done?: boolean; next_module_key?: ModuleKey | null } | null;
    // Perbarui status modul yang baru selesai di ringkasan lokal, supaya
    // layar overview/transisi tetap akurat tanpa perlu fetch ulang.
    setSessionModules((prev) => prev.map((m) => (m.module_key === moduleKey ? { ...m, status: "selesai" as const } : m)));
    if (payload?.done || !payload?.next_module_key) {
      setPhase("success");
      return;
    }
    setPhase("advancing");
    window.setTimeout(() => { void loadModule(payload.next_module_key as ModuleKey); }, 1400);
  }

  function selectAnswer(stepId: string, value: number | string) {
    const next = { ...answers, [stepId]: value };
    setAnswers(next);
    const isLast = idx >= steps.length - 1;
    window.setTimeout(() => {
      if (isLast) void finishAndSubmit(next);
      else setIdx((i) => i + 1);
    }, 320);
  }

  if (phase === "loading") {
    return (
      <div className="selffill-shell">
        <div className="selffill-center"><div className="selffill-spinner" aria-hidden="true" /><p>Memuat test…</p></div>
      </div>
    );
  }

  if (phase === "invalid") {
    return (
      <div className="selffill-shell">
        <div className="selffill-center">
          <img src="/armada-logo.png" alt="Armada Group" className="selffill-logo" />
          <h1>Tautan Tidak Dapat Dibuka</h1>
          <p className="selffill-error-text">{errorMsg}</p>
          <p className="selffill-muted">Hubungi tim HCGA Armada Group untuk mendapatkan tautan baru.</p>
        </div>
      </div>
    );
  }

  if (phase === "success") {
    return (
      <div className="selffill-shell">
        <div className="selffill-center">
          <img src="/armada-logo.png" alt="Armada Group" className="selffill-logo" />
          <div className="selffill-success-badge">✓</div>
          <h1>Terima Kasih!</h1>
          <p>
            Seluruh test Anda, {candidateName || "Kandidat"}, sudah terkirim{totalCount ? ` (${totalCount} dari ${totalCount} modul selesai)` : ""}. Tim HCGA Armada Group
            akan meninjau hasilnya sebagai bagian dari proses rekrutmen — Anda akan dihubungi untuk tahap selanjutnya.
          </p>
          <p className="selffill-muted">Anda dapat menutup halaman ini.</p>
        </div>
      </div>
    );
  }

  if (phase === "submit_error") {
    return (
      <div className="selffill-shell">
        <div className="selffill-center">
          <img src="/armada-logo.png" alt="Armada Group" className="selffill-logo" />
          <h1>Gagal Mengirim Jawaban</h1>
          <p className="selffill-error-text">{submitError}</p>
          <button type="button" className="selffill-submit" style={{ maxWidth: 260, margin: "12px auto 0" }} onClick={() => void finishAndSubmit(answers)}>Coba Kirim Lagi</button>
        </div>
      </div>
    );
  }

  if (phase === "submitting") {
    return (
      <div className="selffill-shell">
        <div className="selffill-center"><div className="selffill-spinner" aria-hidden="true" /><p>Mengirim jawaban…</p></div>
      </div>
    );
  }

  if (phase === "advancing") {
    return (
      <div className="selffill-shell">
        <div className="selffill-center">
          <div className="selffill-success-badge">✓</div>
          <h1>Modul Selesai!</h1>
          <p>Melanjutkan ke modul berikutnya…</p>
        </div>
      </div>
    );
  }

  if (phase === "overview") {
    return (
      <div className="selffill-shell">
        <div className="testrun-wrap">
          <div className="testrun-card">
            <div className="testrun-logo-row"><img src="/armada-logo.png" alt="Armada Group" /><span>Armada Group · Rekrutmen</span></div>
            <h1 className="testrun-h1">Halo, {candidateName || "Kandidat"}</h1>
            <p className="testrun-p">
              Sebagai bagian dari proses rekrutmen, Anda diminta menyelesaikan {totalCount} test berikut secara berurutan dalam satu sesi.
              {doneCount > 0 ? ` ${doneCount} dari ${totalCount} sudah selesai sebelumnya.` : ""}
            </p>
            <div className="testrun-module-list">
              {sessionModules.map((m, i) => (
                <div key={m.module_key} className={`testrun-module-row ${m.status}`}>
                  <span className="testrun-module-num">{m.status === "selesai" ? "✓" : i + 1}</span>
                  <span>{m.test_type}</span>
                  <span className="testrun-module-status">{m.status === "selesai" ? "Selesai" : "Menunggu"}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="selffill-submit"
              onClick={() => {
                const next = sessionModules.find((m) => m.status === "menunggu");
                if (next) void loadModule(next.module_key);
              }}
            >
              {doneCount > 0 ? "Lanjutkan Test" : "Mulai Test"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // phase === "running"
  return (
    <div className="selffill-shell">
      <div className="testrun-wrap">
        <div className="testrun-card">
          <div className="testrun-logo-row"><img src="/armada-logo.png" alt="Armada Group" /><span>Armada Group · Rekrutmen</span></div>

          {mdef && (
            <div className="testrun-module-progress">
              Modul {currentModulePosition || 1} dari {totalCount || 1}: <b>{moduleTestType || mdef.label}</b>
            </div>
          )}

          {currentStep && (
            <>
              <div className="testrun-progress-row">
                <span>{"sectionLabel" in currentStep && currentStep.sectionLabel ? `${currentStep.sectionLabel} · ` : ""}Soal {idx + 1} dari {steps.length}</span>
                <span>{answeredCount} dijawab</span>
              </div>
              <div className="testrun-progress-track"><span style={{ width: `${Math.round(((idx + 1) / steps.length) * 100)}%` }} /></div>

              {currentStep.kind === "likert" && (
                <>
                  <div className="testrun-q-label">Pernyataan</div>
                  <div className="testrun-q-text">{currentStep.text}</div>
                  <div className="testrun-options">
                    {EQ_LIKERT_LABELS.map((label, i) => {
                      const v = i + 1;
                      const sel = answers[currentStep.stepId] === v;
                      return (
                        <button key={v} type="button" className={sel ? "sel" : ""} onClick={() => selectAnswer(currentStep.stepId, v)}>
                          <span className="num">{v}</span>{label}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {currentStep.kind === "mcq" && (
                <>
                  <div className="testrun-q-label">Soal</div>
                  <div className="testrun-q-text">{currentStep.text}</div>
                  <div className="testrun-options">
                    {currentStep.opts.map((opt, i) => {
                      const letter = String.fromCharCode(65 + i);
                      const sel = answers[currentStep.stepId] === i;
                      return (
                        <button key={i} type="button" className={sel ? "sel" : ""} onClick={() => selectAnswer(currentStep.stepId, i)}>
                          <span className="num">{letter}</span>{opt}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {currentStep.kind === "forced" && (
                <>
                  <div className="testrun-q-label">Pilih pernyataan yang lebih menggambarkan Anda</div>
                  <div className="testrun-options">
                    <button type="button" className={answers[currentStep.stepId] === "a" ? "sel" : ""} onClick={() => selectAnswer(currentStep.stepId, "a")}>
                      <span className="num">A</span>{currentStep.aText}
                    </button>
                    <button type="button" className={answers[currentStep.stepId] === "b" ? "sel" : ""} onClick={() => selectAnswer(currentStep.stepId, "b")}>
                      <span className="num">B</span>{currentStep.bText}
                    </button>
                  </div>
                </>
              )}

              {currentStep.kind === "pauli" && (
                <>
                  <p className="testrun-p">Jumlahkan dua angka yang berdampingan. Isi angka satuan hasilnya untuk setiap pasangan.</p>
                  <div className="testrun-pauli-grid" role="group" aria-label={`Tes Pauli baris ${currentStep.row + 1}`}>
                    {currentStep.digits.slice(0, -1).map((digit, col) => {
                      const key = `pauli-${currentStep.row}-${col}`;
                      return <label key={key} className="testrun-pauli-pair">
                        <span>{digit} + {currentStep.digits[col + 1]}</span>
                        <input aria-label={`Baris ${currentStep.row + 1} pasangan ${col + 1}`} inputMode="numeric" pattern="[0-9]" maxLength={1}
                          value={answers[key] ?? ""} onChange={(event) => {
                            const value = event.target.value;
                            if (!/^[0-9]?$/.test(value)) return;
                            setAnswers(previous => {
                              const next = { ...previous };
                              if (value === "") delete next[key]; else next[key] = Number(value);
                              return next;
                            });
                          }} />
                      </label>;
                    })}
                  </div>
                  <div className="testrun-pauli-actions">
                    <button type="button" disabled={idx === 0} onClick={() => setIdx(i => i - 1)}>Baris sebelumnya</button>
                    {idx < steps.length - 1
                      ? <button type="button" onClick={() => setIdx(i => i + 1)}>Baris berikutnya</button>
                      : <button type="button" onClick={() => void finishAndSubmit(answers)}>Kirim jawaban Pauli</button>}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
