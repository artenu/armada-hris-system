import { createElement as h } from "react";
import type { OperationRequest, Decision } from "../api/client.ts";
import { formValues } from "./operations.ts";
export function RequestList({ title,items,busy,onDetail,onDecide,onCancel }: {
 title:string; items:OperationRequest[]; busy:boolean; onDetail:(id:string)=>void;
 onDecide?:(id:string,action:"approve"|"reject",body:Decision)=>void; onCancel?:(id:string,reason:string)=>void;
}) {
 return h("section",{},h("h2",{},title), !items.length && h("p",{},"Belum ada pengajuan."),
 ...items.map(request=>h("article",{ key:request.id,className:"standalone-request" },
 h("strong",{},`${request.request_no} · ${request.title}`),h("p",{},`${request.requester_name} · ${request.status} · ${request.current_approver}`),
 h("p",{},request.details),
 Boolean(request.payload.start_date) && h("p",{},`${request.payload.start_date} — ${request.payload.end_date} · ${request.payload.days} hari kerja`),
 Boolean(request.payload.attendance_date) && h("p",{},`Koreksi ${request.payload.attendance_date} · ${request.payload.requested_status}`),
 request.attendance && h("p",{},`Tercatat: ${request.attendance.date} · ${request.attendance.status} · Masuk ${request.attendance.first_in ?? "—"} · Keluar ${request.attendance.last_out ?? "—"}`),
 h("button",{ className:"secondary",disabled:busy,onClick:()=>onDetail(request.id) },"Detail / Riwayat"),
 onDecide && request.can_decide && h("form",{ className:"standalone-review",onSubmit:(event: Parameters<typeof formValues>[0])=>{
  const values=formValues(event); const button=(event as unknown as { nativeEvent: SubmitEvent }).nativeEvent.submitter as HTMLButtonElement;
  onDecide(request.id,button?.value==="reject"?"reject":"approve",{ note:values.note,takeover_reason:values.takeover_reason });
 } },h("label",{},"Catatan keputusan",h("textarea",{ name:"note",maxLength:5000 })),
 request.takeover_required && h("label",{},"Alasan ambil alih HCGA",h("textarea",{ name:"takeover_reason",required:true,maxLength:5000 })),
 h("div",{ className:"standalone-attendance-actions" },h("button",{ name:"decision",value:"approve",disabled:busy },"Setujui"),h("button",{ name:"decision",value:"reject",className:"secondary",disabled:busy },"Tolak"))),
 onCancel && request.can_cancel && h("form",{ onSubmit:(event:Parameters<typeof formValues>[0])=>{ const values=formValues(event);onCancel(request.id,values.reason); } },
 h("label",{},"Alasan pembatalan",h("input",{ name:"reason",required:true,minLength:5,maxLength:5000 })),h("button",{ className:"secondary",disabled:busy },"Batalkan")),
 request.timeline?.length>0 && h("details",{},h("summary",{},"Jejak pengajuan"),...request.timeline.map((item,index)=>h("p",{key:index},`${item.at} · ${item.event} · ${item.note ?? ""}`))))));
}
