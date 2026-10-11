// V17.37 attendance summary helpers extracted unchanged from LegacyHome.tsx.
export type AttendanceSummary={total:number;present:number;late:number;duty:number;leave:number;absent:number};
export function summarizeAttendanceRows<T extends {attendance_date:string;status:string;late_minutes:number;employee_id?:string}>(rows:T[]):AttendanceSummary{
  const uniqueRows=Array.from(new Map(rows.map(row=>[`${row.employee_id||"self"}|${row.attendance_date}`,row])).values());
  const duty=uniqueRows.filter(row=>row.status==="duty_outside").length;
  // V17.30: klasifikasi "terlambat" HARUS mengikuti status resmi (row.status==="late")
  // yang sudah dihitung mesin absensi dengan mempertimbangkan toleransi keterlambatan
  // per shift (shifts.late_tolerance_minutes) -- BUKAN late_minutes>0 mentah. Sebelumnya
  // baris berstatus "present" tapi punya late_minutes>0 (mis. telat 3-9 menit, masih
  // dalam toleransi shift) ikut dihitung sebagai "Terlambat", membuat Laporan Kehadiran
  // per kategori jauh lebih tinggi dari status resmi karyawan (lihat bugfix log).
  const late=uniqueRows.filter(row=>row.status==="late").length;
  const present=uniqueRows.filter(row=>row.status==="present").length;
  const leave=uniqueRows.filter(row=>["leave","permit","sick","maternity_leave","dispensation","paid_off"].includes(row.status)).length;
  const absent=uniqueRows.filter(row=>row.status==="absent").length;
  return{present,late,duty,leave,absent,total:present+late+duty};
}
export type AttendanceCategoryRow={employee_id:string;employee_no:string;full_name:string;position_name:string;count:number;total_minutes:number};
export function groupAttendanceByCategory<T extends {attendance_date:string;status:string;late_minutes:number;early_leave_minutes:number;employee_id?:string;employee_no?:string;full_name?:string;position_name?:string}>(rows:T[]):Record<string,AttendanceCategoryRow[]>{
  const uniqueRows=Array.from(new Map(rows.map(row=>[`${row.employee_id||"self"}|${row.attendance_date}`,row])).values());
  const buckets:Record<string,T[]>={present:[],late:[],duty:[],early:[],leave:[],absent:[]};
  for(const row of uniqueRows){
    if(row.status==="duty_outside")buckets.duty.push(row);
    // V17.30: sama seperti summarizeAttendanceRows -- percayakan pada status resmi
    // ("late"), jangan re-derive dari late_minutes>0 mentah (lihat catatan di atas).
    else if(row.status==="late")buckets.late.push(row);
    else if(row.status==="present")buckets.present.push(row);
    if(["leave","permit","sick","maternity_leave","dispensation","paid_off"].includes(row.status))buckets.leave.push(row);
    if(row.status==="absent")buckets.absent.push(row);
    if(Number(row.early_leave_minutes||0)>0)buckets.early.push(row);
  }
  const result:Record<string,AttendanceCategoryRow[]>={};
  for(const key of Object.keys(buckets)){
    const byEmployee=new Map<string,AttendanceCategoryRow>();
    for(const row of buckets[key]){
      const id=row.employee_id||"self";
      const minutes=key==="late"?Number(row.late_minutes||0):key==="early"?Number(row.early_leave_minutes||0):0;
      const existing=byEmployee.get(id);
      if(existing){existing.count+=1;existing.total_minutes+=minutes;}
      else byEmployee.set(id,{employee_id:id,employee_no:row.employee_no||"-",full_name:row.full_name||"-",position_name:row.position_name||"-",count:1,total_minutes:minutes});
    }
    result[key]=Array.from(byEmployee.values()).sort((a,b)=>a.full_name.localeCompare(b.full_name));
  }
  return result;
}
