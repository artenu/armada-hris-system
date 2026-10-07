"use client";

import { useEffect, useState } from "react";
import { AuthApiError, standaloneAuthClient, type DirectoryPage, type DirectoryQuery, type ReferenceKind } from "../auth/apiClient";
import { StandaloneEmployeeDirectory, type DirectoryReferences } from "../auth/StandaloneEmployeeDirectory";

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

  return <StandaloneEmployeeDirectory query={query} data={data} references={references} counts={counts}
    loading={loading} error={error} denied={denied} onChange={changeQuery}
    onPage={(page) => setQuery((current) => ({ ...current, page }))} onRetry={() => setReload((value) => value + 1)} />;
}
