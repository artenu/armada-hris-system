import { createElement as h,useState } from "react";
import { getLeaveSummary,getLeaveRequests,previewLeave,submitLeave,cancelLeave,leaveDetail,decideLeave,type LeavePreview } from "../api/leave.ts";
import type { AuthApiError,OperationRequest } from "../api/client.ts";
import { RequestList } from "../shared/RequestList.ts";
import { formValues,jakartaDate } from "../shared/operations.ts";
import { useWorkflow } from "../shared/useWorkflow.ts";
export function LeaveWorkflow({onAuthError}:{onAuthError:(error:AuthApiError)=>void}) {
 const [start,setStart]=useState(jakartaDate);const [end,setEnd]=useState(jakartaDate);
 const [preview,setPreview]=useState<LeavePreview|null>(null);const [selected,setSelected]=useState<OperationRequest|null>(null);
 const state=useWorkflow(async()=>{const summary=await getLeaveSummary(Number(jakartaDate().slice(0,4)));const [own,inbox]=await Promise.all([getLeaveRequests(),summary.can_approve?getLeaveRequests(true):Promise.resolve({items:[]})]);return {summary,own:own.items,inbox:inbox.items};},onAuthError);
 async function detail(id:string,inbox:boolean){await state.run(async()=>{setSelected((await leaveDetail(id,inbox)).request);});}
 return h("section",{},h("h1",{},"Cuti / Izin"),state.busy&&h("p",{role:"status"},"Memuat…"),state.error&&h("p",{role:"alert"},state.error),
 h("button",{className:"secondary",disabled:state.busy,onClick:()=>{void state.run();}},"Muat / Coba lagi"),
 state.data&&h("p",{},`Saldo ${state.data.summary.year}: ${state.data.summary.available} hari · Digunakan ${state.data.summary.used} · Dicadangkan ${state.data.summary.reserved}`),
 h("h2",{},"Pengajuan Cuti / Izin"),h("form",{className:"standalone-operation-form",onSubmit:(event:Parameters<typeof formValues>[0])=>{const v=formValues(event);void state.run(()=>submitLeave({leave_type:v.leave_type,start_date:start,end_date:end,reason:v.reason})).then(ok=>{if(ok)setPreview(null);});}},
 h("label",{},"Jenis",h("select",{name:"leave_type"},...[['annual','Cuti Tahunan'],['permit','Izin'],['sick','Sakit'],['unpaid','Cuti di luar tanggungan'],['special','Cuti Khusus']].map(([value,label])=>h("option",{key:value,value},label)))),
 h("label",{},"Mulai",h("input",{type:"date",required:true,value:start,onChange:(e:{target:{value:string}})=>{setStart(e.target.value);setPreview(null);}})),
 h("label",{},"Selesai",h("input",{type:"date",required:true,min:start,value:end,onChange:(e:{target:{value:string}})=>{setEnd(e.target.value);setPreview(null);}})),
 h("button",{type:"button",className:"secondary",disabled:state.busy||!start||!end,onClick:()=>{void state.run(async()=>{setPreview(await previewLeave({start_date:start,end_date:end}));});}},"Hitung Hari Kerja"),
 preview&&h("p",{role:"status"},`${preview.chargeable_days} hari kerja · ${preview.calendar_days} hari kalender · OFF/libur: ${preview.excluded_dates.join(', ')||'—'}`),
 h("label",{},"Alasan / catatan",h("textarea",{name:"reason",required:true,maxLength:5000})),h("button",{disabled:state.busy},"Kirim Pengajuan")),
 h(RequestList,{title:"Pengajuan Saya",items:state.data?.own??[],busy:state.busy,onDetail:id=>{void detail(id,false);},onCancel:(id,reason)=>{void state.run(()=>cancelLeave(id,reason)).then(()=>setSelected(null));}}),
 state.data?.summary.can_approve&&h(RequestList,{title:"Inbox Persetujuan Cuti / Izin",items:state.data.inbox,busy:state.busy,onDetail:id=>{void detail(id,true);},onDecide:(id,action,body)=>{void state.run(()=>decideLeave(id,action,body)).then(()=>setSelected(null));}}),
 selected&&h(RequestList,{title:"Detail Pengajuan",items:[selected],busy:state.busy,onDetail:()=>setSelected(null)}));
}
