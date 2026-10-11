import { useEffect, useState } from "react";
import { AuthApiError } from "../lib/api/client.ts";
import { operationMessage } from "../lib/operations.ts";
export function useWorkflow<T>(load:()=>Promise<T>,onAuthError:(error:AuthApiError)=>void) {
 const [data,setData]=useState<T|null>(null); const [busy,setBusy]=useState(true); const [error,setError]=useState("");
 function fail(reason:unknown) {
  if(reason instanceof AuthApiError && (reason.status===401 || reason.code==="PASSWORD_CHANGE_REQUIRED")) onAuthError(reason);
  else setError(operationMessage(reason));
 }
 useEffect(()=>{ let active=true;
  load().then(result=>{if(active)setData(result);}).catch(reason=>{if(active)fail(reason);}).finally(()=>{if(active)setBusy(false);});
  return ()=>{active=false;};
 },[]);
 async function run(task?:()=>Promise<unknown>) {
  setBusy(true);setError("");
  try { if(task)await task();setData(await load());return true; }
  catch(reason){fail(reason);return false;} finally{setBusy(false);}
 }
 return {data,busy,error,run};
}
