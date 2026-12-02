import { useCallback, useEffect, useRef, useState } from "react";
import { payrollApi } from "../api/payroll.ts";
import { payrollGroupOf, type PayrollDetailResponse, type PayrollGroup, type PayrollWorkspace } from "../types.ts";
import { useFocusPolling } from "../../../hooks/useFocusPolling.ts";

export function usePayrollWorkspace() {
  const [workspace, setWorkspace] = useState<PayrollWorkspace | null>(null);
  const [selectedRun, setSelectedRun] = useState("");
  const [detail, setDetail] = useState<PayrollDetailResponse | null>(null);
  const [group, setGroup] = useState<PayrollGroup>("ARMADA");
  const groupRef = useRef<PayrollGroup>("ARMADA");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [message, setMessage] = useState("");
  const reload = useCallback(async (preferred?: string) => {
    const result = await payrollApi.workspace();
    if (result.error) { setMessage(result.error.message); return; }
    const data = result.data;
    setWorkspace(data);
    const wanted = preferred || selectedRun;
    const wantedRun = data?.runs.find((row) => row.payroll_run_id === wanted);
    // A run of another payroll group is never selected implicitly; an explicit
    // preference (e.g. a just-created run) switches the group with it.
    if (wantedRun && preferred) { groupRef.current = payrollGroupOf(wantedRun); setGroup(groupRef.current); }
    const id = wantedRun && payrollGroupOf(wantedRun) === groupRef.current ? wanted
      : data?.runs.find((row) => payrollGroupOf(row) === groupRef.current)?.payroll_run_id || "";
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
    if (!id) { setDetail(null); return; }
    const result = await payrollApi.detail({ p_run_id: id });
    if (result.error) setMessage(result.error.message);
    else setDetail(result.data);
  };
  const changeGroup = async (next: PayrollGroup) => {
    groupRef.current = next; setGroup(next); setMessage("");
    await selectRun(workspace?.runs.find((row) => payrollGroupOf(row) === next)?.payroll_run_id || "");
  };
  const mutate = async (action: () => ReturnType<typeof payrollApi.calculate>, success: string) => {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true); setMessage("");
    try {
      const result = await action();
      if (result.error) setMessage(result.error.message);
      else { setMessage(success); await reload(selectedRun); }
      return !result.error;
    } finally { pending.current = false; setBusy(false); }
  };
  return { workspace, selectedRun, detail, busy, message, setMessage, reload, selectRun, mutate, group, changeGroup };
}
