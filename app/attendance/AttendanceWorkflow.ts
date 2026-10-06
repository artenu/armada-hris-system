import { createElement as h, useState } from "react";
import { getSchedule,getCorrections,submitCorrection,correctionDetail,decideCorrection } from "../api/attendance.ts";
import { type AuthApiError,type OperationRequest } from "../api/client.ts";
import { RequestList } from "../shared/RequestList.ts";
import { formValues,jakartaDate } from "../shared/operations.ts";
import { useWorkflow } from "../shared/useWorkflow.ts";
export function AttendanceWorkflow({ reviewer,onAuthError }: { reviewer:boolean;onAuthError:(error:AuthApiError)=>void }) {
 const [date,setDate]=useState(jakartaDate); const [selected,setSelected]=useState<OperationRequest|null>(null);
 const state=useWorkflow(async()=>{const [schedule,own,inbox]=await Promise.all([getSchedule(date),getCorrections(),reviewer?getCorrections(true):Promise.resolve({items:[]})]);return {schedule,own:own.items,inbox:inbox.items};},onAuthError);
 async function detail(id:string,inbox:boolean) { await state.run(async()=>{setSelected((await correctionDetail(id,inbox)).request);}); }
 return h("section",{},h("h2",{},"Jadwal / Periode Kehadiran"),state.busy&&h("p",{role:"status"},"Memuat…"),state.error&&h("p",{role:"alert"},state.error),
 h("form",{className:"standalone-directory-filters",onSubmit:(event:{preventDefault():void})=>{event.preventDefault();void state.run();}},
 h("label",{},"Tanggal jadwal",h("input",{type:"date",required:true,value:date,onChange:(event:{target:{value:string}})=>setDate(event.target.value)})),h("button",{disabled:state.busy,className:"secondary"},"Muat / Coba lagi")),
 state.data&&h("div",{},h("p",{},`${state.data.schedule.schedule?.shift_name??"Belum ada shift"} · ${state.data.schedule.schedule?.is_off?"OFF":"Hari kerja"} · ${state.data.schedule.schedule?.start_time??"—"} – ${state.data.schedule.schedule?.end_time??"—"}`),
 h("p",{},state.data.schedule.calendar?.name??"Kalender belum ditetapkan"),
 ...state.data.schedule.periods.map(period=>h("p",{key:period.id},`${period.code} · ${period.start_date} — ${period.end_date} · ${period.status}`)),
 ...state.data.schedule.operational_days.map((day,i)=>h("p",{key:i},`${day.date} · ${day.day_type} · ${day.notes??""}`))),
 h("h2",{},"Ajukan Koreksi Kehadiran"),
 h("form",{className:"standalone-operation-form",onSubmit:(event:Parameters<typeof formValues>[0])=>{
  const form=event.currentTarget;const v=formValues(event);void state.run(()=>submitCorrection({date:v.date,first_in:v.first_in||null,last_out:v.last_out||null,status:v.status,reason:v.reason})).then(ok=>{if(ok)form.reset();});
 }},h("label",{},"Tanggal absensi",h("input",{name:"date",type:"date",required:true,max:jakartaDate(),defaultValue:jakartaDate()})),
 h("label",{},"Usulan jam masuk",h("input",{name:"first_in",type:"time"})),h("label",{},"Usulan jam keluar",h("input",{name:"last_out",type:"time"})),
 h("label",{},"Status usulan",h("select",{name:"status"},...[['present','Hadir'],['late','Terlambat'],['duty_outside','Dinas Luar'],['sick','Sakit'],['permit','Izin'],['absent','Absen']].map(([value,label])=>h("option",{key:value,value},label)))),
 h("label",{},"Alasan koreksi",h("textarea",{name:"reason",required:true,minLength:5,maxLength:5000})),h("button",{disabled:state.busy},"Kirim Koreksi")),
 h(RequestList,{title:"Koreksi Saya",items:state.data?.own??[],busy:state.busy,onDetail:id=>{void detail(id,false);}}),
 reviewer&&h(RequestList,{title:"Inbox Koreksi HCGA",items:state.data?.inbox??[],busy:state.busy,onDetail:id=>{void detail(id,true);},onDecide:(id,action,body)=>{void state.run(()=>decideCorrection(id,action,body)).then(()=>setSelected(null));}}),
 selected&&h(RequestList,{title:"Detail Koreksi",items:[selected],busy:state.busy,onDetail:()=>setSelected(null)}));
}
