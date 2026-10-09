import { useCallback, useEffect, useState } from "react";
import { payrollApi } from "../api/payroll.ts";
import type { PayrollDetailResponse, PayrollWorkspace } from "../types.ts";
import { useFocusPolling } from "../../../shared/useFocusPolling.ts";

export function usePayrollWorkspace() {
  const [workspace, setWorkspace] = useState<PayrollWorkspace | null>(null);
  const [selectedRun, setSelectedRun] = useState("");
  const [detail, setDetail] = useState<PayrollDetailResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const reload = useCallback(async (preferred?: string) => {
    const result = await payrollApi.workspace();
    if (result.error) { setMessage(result.error.message); return; }
    const data = result.data;
    setWorkspace(data);
    const id = preferred || selectedRun || data?.runs[0]?.payroll_run_id || "";
    setSelectedRun(id);
    if (id) {
      const current = await payrollApi.detail({ p_run_id: id });
      if (current.error) setMessage(current.error.message);
      else setDetail(current.data);
    } else setDetail(null);
  }, [selectedRun]);
  useEffect(() => { void reload(); }, []); // initial workspace load
  useFocusPolling(async () => { if (!busy) await reload(selectedRun); });
  const selectRun = async (id: string) => {
    setSelectedRun(id); setMessage("");
    const result = await payrollApi.detail({ p_run_id: id });
    if (result.error) setMessage(result.error.message);
    else setDetail(result.data);
  };
  const mutate = async (action: () => ReturnType<typeof payrollApi.calculate>, success: string) => {
    setBusy(true); setMessage("");
    try {
      const result = await action();
      if (result.error) setMessage(result.error.message);
      else { setMessage(success); await reload(selectedRun); }
      return !result.error;
    } finally { setBusy(false); }
  };
  return { workspace, selectedRun, detail, busy, message, setMessage, reload, selectRun, mutate };
}
