import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync,readdirSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StandaloneAuthClient,AuthApiError } from '../src/lib/api/client.ts';
import { getSchedule,getCorrections,submitCorrection,correctionDetail,decideCorrection } from '../src/lib/api/attendance.ts';
import { getLeaveSummary,previewLeave,submitLeave,getLeaveRequests,leaveDetail,cancelLeave,decideLeave } from '../src/lib/api/leave.ts';
import { getRequestTypes,getRequests,submitRequest,requestDetail,decideRequest } from '../src/lib/api/requests.ts';
import { AttendanceWorkflow, attendancePeriodNavigation } from '../src/features/attendance/AttendanceWorkflow.ts';
import { LeaveWorkflow } from '../src/features/leave/LeaveWorkflow.ts';
import { RequestWorkflow } from '../src/features/requests/RequestWorkflow.ts';
import { RequestList } from '../src/components/RequestList.ts';
import { attendanceStatusLabel, operationMessage, requestStatusLabel } from '../src/lib/operations.ts';
import { StandaloneNavigation } from '../src/layouts/navigation/StandaloneNavigation.ts';
const id='00000000-0000-4000-8000-000000000001';
test('attendance period navigation orders periods and disables both boundaries',()=>{
 const periods=[
  {id:'b',code:'DEV-B',start_date:'2026-10-16',end_date:'2026-10-31',status:'open'},
  {id:'a',code:'DEV-A',start_date:'2026-10-01',end_date:'2026-10-15',status:'locked'},
  {id:'c',code:'DEV-C',start_date:'2026-11-01',end_date:'2026-11-15',status:'open'}];
 const first=attendancePeriodNavigation(periods,'2026-10-06');
 assert.equal(first.current.code,'DEV-A');assert.equal(first.previous,null);assert.equal(first.next.code,'DEV-B');
 const middle=attendancePeriodNavigation(periods,'2026-10-20');
 assert.equal(middle.current.code,'DEV-B');assert.equal(middle.previous.code,'DEV-A');assert.equal(middle.next.code,'DEV-C');
 const last=attendancePeriodNavigation(periods,'2026-11-05');
 assert.equal(last.current.code,'DEV-C');assert.equal(last.next,null);
 assert.equal(attendancePeriodNavigation([], '2026-10-06').current,null);
});
function mocked(handler=()=>({body:{items:[]}})) {
 const calls=[];const client=new StandaloneAuthClient('http://localhost:3001',async(url,init)=>{
  calls.push({url,init});const result=handler(url,init,calls);return new Response(JSON.stringify(result.body),{status:result.status??200,headers:{'Content-Type':'application/json'}});
 });return {client,calls};
}
test('Attendance correction/schedule endpoints use Node self-service and review namespaces',async()=>{
 const {client,calls}=mocked();await getSchedule('2026-10-06',client);await getCorrections(false,client);await getCorrections(true,client);
 const body={date:'2026-10-06',first_in:'08:00',last_out:'17:00',status:'present',reason:'DEV correction'};
 await submitCorrection(body,client);await correctionDetail(id,false,client);await correctionDetail(id,true,client);
 await decideCorrection(id,'approve',{note:'DEV approval'},client);await decideCorrection(id,'reject',{},client);
 assert.equal(new URL(calls[0].url).pathname,'/api/me/attendance/schedule');assert.equal(new URL(calls[0].url).searchParams.get('date'),'2026-10-06');
 assert.deepEqual(JSON.parse(calls[3].init.body),body);assert.match(calls[6].url,/\/api\/attendance\/corrections\/.*\/approve$/);
 for(const call of calls){assert.equal(new URL(call.url).origin,'http://localhost:3001');assert.equal(call.init.credentials,'include');assert.doesNotMatch(call.url,/employee_id/);}
});
test('Leave summary, preview, submission, cancellation, history and decisions use purpose APIs',async()=>{
 const {client,calls}=mocked();await getLeaveSummary(2026,client);await previewLeave({start_date:'2026-10-12',end_date:'2026-10-13'},client);
 await submitLeave({leave_type:'annual',start_date:'2026-10-12',end_date:'2026-10-13',reason:'DEV leave'},client);
 await getLeaveRequests(false,client);await getLeaveRequests(true,client);await leaveDetail(id,true,client);
 await cancelLeave(id,'DEV cancellation',client);await decideLeave(id,'approve',{takeover_reason:'DEV takeover'},client);await decideLeave(id,'reject',{note:'DEV reject'},client);
 assert.match(calls[0].url,/summary\?year=2026$/);assert.deepEqual(JSON.parse(calls[1].init.body),{start_date:'2026-10-12',end_date:'2026-10-13'});
 assert.deepEqual(JSON.parse(calls[6].init.body),{reason:'DEV cancellation'});assert.match(calls[7].url,/\/approve$/);assert.match(calls[8].url,/\/reject$/);
});
test('generic Request APIs do not accept a workflow payload from the view',async()=>{
 const {client,calls}=mocked();await getRequestTypes(client);await getRequests(false,client);await getRequests(true,client);
 await submitRequest({type_code:'DEV_SERVICE',title:'DEV title',details:'DEV details'},client);await requestDetail(id,false,client);await decideRequest(id,'approve',{},client);
 assert.match(calls[0].url,/\/api\/me\/requests\/types$/);assert.deepEqual(JSON.parse(calls[3].init.body),{type_code:'DEV_SERVICE',title:'DEV title',details:'DEV details'});
 assert.match(calls[5].url,/\/api\/requests\/.*\/approve$/);
});
test('workflow action 401 refreshes once and retries with Bearer token and same payload',async()=>{
 let decisions=0;const {client,calls}=mocked(url=>new URL(url).pathname==='/api/auth/refresh'?{body:{access_token:'fresh-test-access'}}:
  ++decisions===1?{status:401,body:{error:'UNAUTHORIZED'}}:{body:{status:'approved'}});
 assert.deepEqual(await decideLeave(id,'approve',{note:'DEV note'},client),{status:'approved'});
 assert.equal(calls.length,3);assert.equal(calls[0].init.body,calls[2].init.body);assert.equal(calls[2].init.headers.get('Authorization'),'Bearer fresh-test-access');
});
test('rule/API error states retain normalized code and friendly message',async()=>{
 const {client}=mocked(()=>({status:409,body:{error:'CORRECTION_ALREADY_PENDING'}}));
 await assert.rejects(submitCorrection({date:'2026-10-06',first_in:null,last_out:null,status:'present',reason:'DEV correction'},client),e=>e instanceof AuthApiError&&e.code==='CORRECTION_ALREADY_PENDING');
 assert.match(operationMessage(new AuthApiError('CORRECTION_ALREADY_PENDING',409)),/koreksi aktif/);
 assert.match(operationMessage(new AuthApiError('INSUFFICIENT_LEAVE_BALANCE',422)),/Saldo cuti/);
 assert.match(operationMessage(new AuthApiError('LEAVE_INTERVAL_OVERLAP',409)),/bertabrakan/);
 assert.match(operationMessage(new AuthApiError('FORBIDDEN',403)),/tidak berwenang/);
 assert.match(operationMessage(new AuthApiError('ATTENDANCE_DAY_MISSING',422)),/Belum ada catatan absensi.*input absensi manual/);
 assert.equal(requestStatusLabel('rejected'),'Ditolak'); assert.equal(requestStatusLabel('submitted'),'Menunggu'); assert.equal(requestStatusLabel('unknown_x'),'unknown_x');
 assert.equal(attendanceStatusLabel('late'),'Terlambat'); assert.equal(attendanceStatusLabel('duty_outside'),'Dinas luar'); assert.equal(attendanceStatusLabel(null),'—');
});
test('Phase 1 views render loading/forms without administrator controls for employee',()=>{
 for(const [Component,label] of [[AttendanceWorkflow,'Ajukan Koreksi'],[LeaveWorkflow,'Cuti / Izin'],[RequestWorkflow,'Layanan / Request']]) {
  const html=renderToStaticMarkup(createElement(Component,{reviewer:false,onAuthError(){}}));
  assert.match(html,new RegExp(label));assert.match(html,/Memuat/);assert.doesNotMatch(html,/Inbox.*HCGA/);
 }
 const nav=renderToStaticMarkup(createElement(StandaloneNavigation,{user:{roles:[{role:'employee'}]},current:'leave',onNavigate(){}}));
 for(const label of ['Profil Saya','Kehadiran','Cuti / Izin','Layanan / Request'])assert.ok(nav.includes(label));assert.doesNotMatch(nav,/Karyawan/);
});
test('request details render pending/approved status, original attendance and audit timeline',()=>{
 const request={id,request_no:'DEV-REQUEST',title:'DEV correction',requester_name:'DEV Employee',details:'DEV reason',status:'submitted',current_approver:'DEV HCGA',payload:{attendance_date:'2026-10-06',requested_status:'present'},
  attendance:{date:'2026-10-06',first_in:'2026-10-06T01:00:00Z',last_out:null,status:'late'},can_decide:true,can_cancel:true,takeover_required:true,timeline:[{event:'submitted',note:'DEV audit',at:'2026-10-06'}]};
 const html=renderToStaticMarkup(createElement(RequestList,{title:'DEV inbox',items:[request],busy:false,onDetail(){},onDecide(){},onCancel(){}}));
 for(const value of ['submitted','Tercatat','DEV audit','Setujui','Tolak','Batalkan'])assert.ok(html.includes(value));
 assert.doesNotMatch(html,/Alasan ambil alih HCGA/); // The decision form opens in a dialog after the reviewer chooses an action.
 const complete=renderToStaticMarkup(createElement(RequestList,{title:'DEV history',items:[{...request,status:'approved',can_decide:false,can_cancel:false}],busy:false,onDetail(){},onDecide(){},onCancel(){}}));
 assert.match(complete,/approved/);assert.doesNotMatch(complete,/Setujui|Batalkan/);
});
test('all migrated Phase 1 folders have zero direct Supabase auth/from/rpc calls',()=>{
 for(const folder of ['src/lib/api','src/features/attendance','src/features/leave','src/features/requests','src/lib','src/components','src/hooks']) {
  const root=new URL(`../${folder}/`,import.meta.url);
  for(const file of readdirSync(root)) if(file.endsWith('.ts'))assert.doesNotMatch(readFileSync(new URL(file,root),'utf8'),/supabase\s*\.\s*(rpc|from|auth)/i);
 }
});
