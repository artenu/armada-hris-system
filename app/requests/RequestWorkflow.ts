import { createElement as h,useState } from "react";
import { getRequestTypes,getRequests,submitRequest,requestDetail,decideRequest } from "../api/requests.ts";
import type { AuthApiError,OperationRequest } from "../api/client.ts";
import { RequestList } from "../shared/RequestList.ts";
import { formValues } from "../shared/operations.ts";
import { useWorkflow } from "../shared/useWorkflow.ts";
export function RequestWorkflow({reviewer,onAuthError}:{reviewer:boolean;onAuthError:(error:AuthApiError)=>void}) {
 const [selected,setSelected]=useState<OperationRequest|null>(null);
 const state=useWorkflow(async()=>{const [types,own,inbox]=await Promise.all([getRequestTypes(),getRequests(),reviewer?getRequests(true):Promise.resolve({items:[]})]);return {types:types.items,own:own.items,inbox:inbox.items};},onAuthError);
 async function detail(id:string,inbox:boolean){await state.run(async()=>{setSelected((await requestDetail(id,inbox)).request);});}
 return h("section",{},h("h1",{},"Layanan / Request"),state.busy&&h("p",{role:"status"},"Memuat…"),state.error&&h("p",{role:"alert"},state.error),
 h("button",{className:"secondary",disabled:state.busy,onClick:()=>{void state.run();}},"Muat / Coba lagi"),
 h("form",{className:"standalone-operation-form",onSubmit:(event:Parameters<typeof formValues>[0])=>{const form=event.currentTarget;const v=formValues(event);void state.run(()=>submitRequest({type_code:v.type_code,title:v.title,details:v.details})).then(ok=>{if(ok)form.reset();});}},
 h("label",{},"Jenis layanan",h("select",{name:"type_code",required:true},...(state.data?.types??[]).map(type=>h("option",{key:type.code,value:type.code},type.name)))),
 h("label",{},"Judul",h("input",{name:"title",required:true,maxLength:500})),h("label",{},"Rincian",h("textarea",{name:"details",required:true,maxLength:5000})),
 h("button",{disabled:state.busy||!state.data?.types.length},"Kirim Request")),
 h(RequestList,{title:"Riwayat Layanan Saya",items:(state.data?.own??[]).filter(request=>request.type_code!=="LEAVE"),busy:state.busy,onDetail:id=>{void detail(id,false);}}),
 reviewer&&h(RequestList,{title:"Inbox Layanan HCGA",items:state.data?.inbox??[],busy:state.busy,onDetail:id=>{void detail(id,true);},onDecide:(id,action,body)=>{void state.run(()=>decideRequest(id,action,body)).then(()=>setSelected(null));}}),
 selected&&h(RequestList,{title:"Detail Layanan",items:[selected],busy:state.busy,onDetail:()=>setSelected(null)}));
}
