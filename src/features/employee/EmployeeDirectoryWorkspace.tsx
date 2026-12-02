"use client";

import { useEffect, useState } from "react";
import { AuthApiError, standaloneAuthClient, type DirectoryPage, type DirectoryQuery, type ReferenceKind } from "../../lib/api/apiClient";
import { StandaloneEmployeeDirectory, type DirectoryReferences } from "./StandaloneEmployeeDirectory";
import { EmployeeProfileEditor, buildEmployeeBiodata, loadNamedAddresses } from "./EmployeeProfileEditor.tsx";
import { employeeProfileApi } from "./api/employeeProfile.ts";
import PdfBiodataViewer from "../../components/PdfBiodataViewer.tsx";

const referenceKinds: ReferenceKind[] = ["companies", "departments", "divisions", "positions", "work-locations", "employment-types"];
const emptyReferences = (): DirectoryReferences => ({ companies: [], departments: [], divisions: [], positions: [], "work-locations": [], "employment-types": [] });

export function EmployeeDirectoryWorkspace({ onAuthError }: { onAuthError: (error: AuthApiError) => void }) {
  const [query, setQuery] = useState<DirectoryQuery>({ page: 1, page_size: 20 });
  const [data, setData] = useState<DirectoryPage | null>(null);
  const [references, setReferences] = useState<DirectoryReferences>(emptyReferences);
  const [counts, setCounts] = useState<{ active: number; inactive: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const [reload, setReload] = useState(0);
  const [fullProfileId, setFullProfileId] = useState<string | null>(null);
  const [biodata, setBiodata] = useState<{ title: string; blobUrl: string; fileName: string } | null>(null);
  const [biodataBusy, setBiodataBusy] = useState(false);
  // V17: the employee name opened the biodata PDF built from the full HCGA profile.
  async function openBiodata(id: string) {
    setBiodataBusy(true);
    try {
      const { data: full, error: loadError } = await employeeProfileApi().load(id);
      if (loadError || !full) throw new Error(loadError?.message || "Biodata belum tersedia.");
      const blob = await buildEmployeeBiodata(full.profile, await loadNamedAddresses(id));
      setBiodata({ title: `Biodata — ${full.profile.full_name}`, blobUrl: URL.createObjectURL(blob), fileName: `Biodata_${full.profile.full_name.replace(/\s+/g, "_")}.pdf` });
    } catch (cause) { window.alert(cause instanceof Error ? cause.message : "Gagal menyiapkan PDF biodata."); }
    finally { setBiodataBusy(false); }
  }

  useEffect(() => {
    let active = true;
    Promise.all(referenceKinds.map(async (kind) => [kind, await standaloneAuthClient.getReference(kind)] as const))
      .then((entries) => { if (active) setReferences(Object.fromEntries(entries) as DirectoryReferences); })
      .catch((reason) => { if (active) handleError(reason); });
    Promise.all(["active", "inactive"].map((status) => standaloneAuthClient.getDirectory({ page: 1, page_size: 1, status: status as DirectoryQuery["status"] })))
      .then(([activeResult, inactiveResult]) => { if (active) setCounts({ active: activeResult.total, inactive: inactiveResult.total }); })
      .catch((reason) => { if (active) handleError(reason); });
    return () => { active = false; };
  }, [reload]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    standaloneAuthClient.getDirectory(query)
      .then((result) => { if (active) { setData(result); setDenied(false); } })
      .catch((reason) => { if (active) handleError(reason); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query, reload]);

  function handleError(reason: unknown) {
    if (reason instanceof AuthApiError && (reason.status === 401 || reason.code === "PASSWORD_CHANGE_REQUIRED")) onAuthError(reason);
    else if (reason instanceof AuthApiError && reason.status === 403) { setDenied(true); setData(null); }
    else setError(reason instanceof AuthApiError ? `Direktori gagal dimuat (HTTP ${reason.status}). Silakan coba lagi.` : "Direktori belum dapat dimuat. Periksa koneksi dan coba lagi.");
  }

  function changeQuery(patch: Partial<DirectoryQuery>) {
    setQuery((current) => {
      const next = { ...current, ...patch, page: 1 };
      if ("company_id" in patch) { delete next.department_id; delete next.division_id; delete next.position_id; }
      else if ("department_id" in patch) { delete next.division_id; delete next.position_id; }
      else if ("division_id" in patch) delete next.position_id;
      return next;
    });
  }

  if (fullProfileId) return <EmployeeProfileEditor employeeId={fullProfileId} references={references} onBack={() => setFullProfileId(null)} onSaved={() => setReload((value) => value + 1)} />;
  return <>
    <StandaloneEmployeeDirectory query={query} data={data} references={references} counts={counts}
      loading={loading} error={error} denied={denied} onChange={changeQuery}
      onPage={(page) => setQuery((current) => ({ ...current, page }))} onRetry={() => setReload((value) => value + 1)}
      onFullProfile={setFullProfileId} onBiodata={(id) => void openBiodata(id)} biodataBusy={biodataBusy} />
    {biodata && <PdfBiodataViewer title={biodata.title} blobUrl={biodata.blobUrl} fileName={biodata.fileName} onClose={() => { URL.revokeObjectURL(biodata.blobUrl); setBiodata(null); }} />}
  </>;
}
