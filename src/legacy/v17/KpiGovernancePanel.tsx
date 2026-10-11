"use client";
import {FormEvent,useEffect,useMemo,useState} from "react";
import {supabase} from "./supabase";

type Employee={id:string;employee_no:string;full_name:string;position:string;department:string;manager_id?:string|null};
type Profile={id:string;position_name:string;name:string;description?:string;version_no:number;effective_from:string;status:string};
type Assignment={employee_id:string;profile_id:string;effective_from:string;profile_name:string;position_name:string};
type Evaluator={employee_id:string;evaluator_id:string;evaluator_step:string;sequence_no:number};
type Workspace={can_manage:boolean;employees:Employee[];profiles:Profile[];assignments:Assignment[];evaluators:Evaluator[]};
const STEPS=[["supervisor","Atasan langsung"],["head","Kepala fungsi"],["hcga","HCGA"],["director","Direktur"]] as const;
const STEP_INFO:Record<string,string>={supervisor:"Menilai hasil kerja, bukti, dan kompetensi sehari-hari.",head:"Melakukan kalibrasi lintas tim/fungsi.",hcga:"Mengendalikan proses, kepatuhan, dan publikasi hasil.",director:"Memberi keputusan akhir untuk assessment strategis."};

export default function KpiGovernancePanel(){
 const [data,setData]=useState<Workspace>({can_manage:false,employees:[],profiles:[],assignments:[],evaluators:[]});
 const [employeeId,setEmployeeId]=useState(""),[profileId,setProfileId]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [effective,setEffective]=useState(new Date().toISOString().slice(0,10));
 const employee=useMemo(()=>data.employees.find(x=>x.id===employeeId),[data.employees,employeeId]);
 async function load(){const{data:result,error}=await supabase.rpc("get_kpi_governance_workspace");if(error)setMessage(error.message);else setData(result as Workspace);}
 useEffect(()=>{void load();},[]);
 async function assign(event:FormEvent){event.preventDefault();setBusy(true);const{error}=await supabase.rpc("assign_kpi_profile",{p_employee_id:employeeId,p_profile_id:profileId,p_effective_from:effective,p_note:"Penetapan dari Master Hierarki"});setBusy(false);setMessage(error?error.message:"Profil KPI berhasil ditetapkan kepada karyawan.");if(!error)await load();}
 async function setEvaluator(step:string,evaluatorId:string){if(!employeeId||!evaluatorId)return;setBusy(true);const{error}=await supabase.rpc("set_kpi_evaluator",{p_employee_id:employeeId,p_evaluator_id:evaluatorId,p_step:step,p_effective_from:effective,p_required:true,p_note:"Penetapan Master Penilai KPI, Assessment, dan Persetujuan"});setBusy(false);setMessage(error?error.message:`Penilai ${STEPS.find(x=>x[0]===step)?.[1]} berhasil diperbarui.`);if(!error)await load();}
 async function editProfile(profile:Profile){const name=window.prompt("Nama profil KPI",profile.name);if(!name)return;const description=window.prompt("Deskripsi jabatan dan ruang lingkup KPI",profile.description||"");if(description===null)return;setBusy(true);const{error}=await supabase.rpc("save_kpi_job_profile",{p_profile_id:profile.id,p_name:name,p_description:description,p_effective_from:effective,p_status:"published"});setBusy(false);setMessage(error?error.message:"Versi baru profil jabatan berhasil diterbitkan.");if(!error)await load();}
 const assignment=data.assignments.find(x=>x.employee_id===employeeId);
 const employeeEvaluators=employee?data.evaluators.filter(x=>x.employee_id===employee.id):[];
 const completedSteps=STEPS.filter(([step])=>employeeEvaluators.some(x=>x.evaluator_step===step)).length;
 const directEvaluator=employeeEvaluators.find(x=>x.evaluator_step==="supervisor");
 const directEvaluatorName=data.employees.find(x=>x.id===directEvaluator?.evaluator_id)?.full_name;
 return <section className="kpi-governance-panel">
  <header className="hierarchy-master-head"><div><p className="eyebrow">MASTER PENILAI & HIERARKI</p><h2>Satu aturan penilai untuk seluruh sistem</h2><p>Menentukan siapa yang dinilai, siapa penilainya, urutan pemeriksaan, dan tujuan tombol Kirim ke atasan.</p></div><div className="hierarchy-system-tags"><span>KPI</span><span>Assessment</span><span>Persetujuan</span></div></header>
  <div className="hierarchy-flow"><span><b>1</b>Karyawan mengisi hasil dan bukti</span><i>→</i><span><b>2</b>Atasan langsung menilai</span><i>→</i><span><b>3</b>Kepala fungsi mengkalibrasi</span><i>→</i><span><b>4</b>HCGA mengendalikan</span><i>→</i><span><b>5</b>Direktur memutuskan bila diperlukan</span></div>
  {message&&<div className="request-feedback">{message}</div>}
  <form onSubmit={assign} className="governance-selector"><label>Karyawan<select required value={employeeId} onChange={e=>{setEmployeeId(e.target.value);const a=data.assignments.find(x=>x.employee_id===e.target.value);setProfileId(a?.profile_id||"");}}><option value="">Pilih karyawan</option>{data.employees.map(x=><option key={x.id} value={x.id}>{x.employee_no} · {x.full_name} · {x.position}</option>)}</select></label><label>Profil KPI<select required value={profileId} onChange={e=>setProfileId(e.target.value)}><option value="">Pilih profil jabatan</option>{data.profiles.filter(x=>x.status==="published").map(x=><option key={x.id} value={x.id}>{x.position_name} · V{x.version_no}</option>)}</select></label><label>Mulai berlaku<input type="date" required value={effective} onChange={e=>setEffective(e.target.value)}/></label><button className="primary-action" disabled={busy}>Tetapkan KPI</button></form>
  {employee&&<><div className={`hierarchy-readiness ${completedSteps===4?"complete":"incomplete"}`}><div><b>{completedSteps===4?"Hierarki lengkap":"Hierarki belum lengkap"}</b><span>{completedSteps} dari 4 tingkat penilai telah ditetapkan.</span></div><div><span>Tujuan Kirim ke atasan</span><strong>{directEvaluatorName||"DIBLOKIR - tetapkan Atasan Langsung"}</strong></div></div><div className="evaluator-matrix"><div className="matrix-person"><span>KARYAWAN YANG DINILAI</span><b>{employee.employee_no} · {employee.full_name}</b><span>{employee.position} · {employee.department}</span><em>{assignment?`Profil KPI: ${assignment.profile_name}`:"Profil KPI belum ditetapkan"}</em></div>{STEPS.map(([step,label])=>{const current=data.evaluators.find(x=>x.employee_id===employee.id&&x.evaluator_step===step);return <label key={step}><span>{label}<small>{STEP_INFO[step]}</small></span><select value={current?.evaluator_id||""} onChange={e=>void setEvaluator(step,e.target.value)}><option value="">Belum ditetapkan</option>{data.employees.filter(x=>x.id!==employee.id).map(x=><option key={x.id} value={x.id}>{x.employee_no} · {x.full_name}</option>)}</select></label>})}</div></>}
  <div className="profile-catalog"><h3>Profil jabatan KPI</h3>{data.profiles.filter(x=>x.status==="published").map(x=><article key={x.id}><div><b>{x.position_name}</b><span>{x.name} · V{x.version_no}</span><small>{x.description||"Deskripsi jabatan belum diisi."}</small></div><button type="button" disabled={busy} onClick={()=>void editProfile(x)}>Edit dan buat versi</button></article>)}</div>
 </section>;
}
