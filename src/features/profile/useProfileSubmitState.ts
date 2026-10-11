import { useEffect, useState } from "react";
import { standaloneAuthClient } from "../../lib/api/apiClient.ts";
import { profileCompletion } from "./profileCompletion.ts";

type EditResponse = { data: { status: string; employee: Record<string, string | null>; addresses: Array<Record<string, unknown> & { address_type: string }> } };

// Own profile workflow state for the V17 dashboard submit banner. Uses the
// same own-profile routes as Profil Saya.
export function useProfileSubmitState(enabled: boolean) {
  const [state, setState] = useState<{ status: string; completion: number } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    const { data } = await standaloneAuthClient.requestOperation<EditResponse>("/api/me/profile/edit");
    setState({ status: data.status, completion: profileCompletion(data.employee,
      data.addresses.find(row => row.address_type === "ktp"), data.addresses.find(row => row.address_type === "domicile")) });
  }
  useEffect(() => { if (enabled) void load().catch(() => setState(null)); }, [enabled]);
  async function submit() {
    setBusy(true); setMessage("");
    try { await standaloneAuthClient.requestOperation("/api/me/profile/submit", "POST"); await load(); setMessage("Profil berhasil dikirim dan terkunci sampai diperiksa HCGA."); }
    catch { setMessage("Profil belum dapat dikirim. Lengkapi data di Profil Saya."); }
    finally { setBusy(false); }
  }
  return { state, message, busy, submit };
}
