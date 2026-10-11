// V17.37 importAttendanceBackup() parsing extracted unchanged from LegacyHome.tsx
// (JSON backup and "Catatan Kehadiran Karyawan" machine XLS). Only the call
// boundary changed: rows are returned and sent to Node in batches of 150.
import { loadXlsxLib } from "../../lib/xlsxLoader.ts";
import { localDateKey } from "../../lib/legacyPrint.ts";
import type { RosterEmployee as EmployeeRow } from "./api/attendanceAdmin.ts";

const loadLegacyExcelParser = loadXlsxLib;

export async function parseAttendanceBackup(file: File, employees: EmployeeRow[]) {
      const rows:Array<Record<string,unknown>>=[];let unsupported=0;const fallbackFingerprintNames=new Set<string>();const aliasMatches=new Set<string>();
      if(file.name.toLowerCase().endsWith(".json")){
        const backup=JSON.parse(await file.text()) as {roster:Array<{id:string;nik:string}>;periods:Record<string,{cells:Record<string,Record<string,{masuk?:string;keluar?:string;status?:string;note?:string;keterangan?:string}>>}>};
        const roster=new Map(backup.roster.map(x=>[x.id,x.nik]));const statusMap:Record<string,string>={"":"present",OFF:"off",L:"holiday",DL:"present",I:"permit",S:"sick",C:"leave"};
        Object.values(backup.periods||{}).forEach(period=>Object.entries(period.cells||{}).forEach(([localId,days])=>Object.entries(days||{}).forEach(([date,value])=>{const code=value.status||"";if(!(code in statusMap)){unsupported++;return}const employeeNo=roster.get(localId);if(!employeeNo)return;rows.push({employee_no:employeeNo,attendance_date:date,first_in:value.masuk||"",last_out:value.keluar||"",status:statusMap[code],source_note:value.note||value.keterangan||"Backup Absensi Armada"})})));
      }else{
        if(!file.name.toLowerCase().includes("catatan kehadiran karyawan"))throw new Error("Gunakan file Catatan Kehadiran Karyawan.xls sebagai sumber utama.");
        const XLSX=await loadLegacyExcelParser();const book=XLSX.read(await file.arrayBuffer(),{type:"array",cellDates:true});const matrix=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,raw:false,defval:""}) as unknown[][];
        const clean=(v:unknown)=>String(v??"").trim();const key=(v:unknown)=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,"");
        const employeeByName=new Map(employees.map(e=>[key(e.full_name),e.employee_no]));const employeeNos=new Set(employees.map(e=>e.employee_no.toUpperCase()));
        const editDistance=(left:string,right:string)=>{const previous=Array.from({length:right.length+1},(_,i)=>i);for(let i=1;i<=left.length;i++){let diagonal=previous[0];previous[0]=i;for(let j=1;j<=right.length;j++){const saved=previous[j];previous[j]=Math.min(previous[j]+1,previous[j-1]+1,diagonal+(left[i-1]===right[j-1]?0:1));diagonal=saved}}return previous[right.length]};
        const resolveEmployeeNo=(rawName:unknown)=>{
          const normalized=key(rawName);if(!normalized)return undefined;
          const exact=employeeByName.get(normalized);if(exact)return exact;
          // Laporan mesin sering hanya menyimpan nama panggilan/nama depan (mis. ALISA,
          // RUFIKA, DAHNIAR), sedangkan master HCGA menyimpan nama lengkap. Gunakan
          // prefix hanya bila hasilnya unik agar tidak salah mengaitkan karyawan.
          const prefixMatches=employees.filter(e=>{const master=key(e.full_name);return master.startsWith(normalized)||normalized.startsWith(master)});
          if(prefixMatches.length===1){aliasMatches.add(`${clean(rawName)}   ${prefixMatches[0].full_name}`);return prefixMatches[0].employee_no}
          const sourceFirst=key(clean(rawName).split(/\s+/)[0]);const ranked=employees.map(employee=>{const masterFirst=key(clean(employee.full_name).split(/\s+/)[0]);return{employee,distance:editDistance(sourceFirst,masterFirst)}}).sort((a,b)=>a.distance-b.distance);const limit=sourceFirst.length>=5?2:1;
          if(ranked[0]&&ranked[0].distance<=limit&&(!ranked[1]||ranked[1].distance>ranked[0].distance)){aliasMatches.add(`${clean(rawName)}   ${ranked[0].employee.full_name}`);return ranked[0].employee.employee_no}
          return undefined;
        };
        const dateValue=(value:unknown)=>{const s=clean(value);const m=s.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);if(m)return `${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`;const iso=s.match(/(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);return iso?`${iso[1]}-${iso[2].padStart(2,"0")}-${iso[3].padStart(2,"0")}`:""};
        const timeValue=(value:unknown)=>{const s=clean(value);const m=s.match(/(\d{1,2}):(\d{2})/);return m?`${m[1].padStart(2,"0")}:${m[2]}`:""};
        const periodText=matrix.flat().map(clean).find(v=>/Tanggal Kehadiran\s*:/i.test(v))||"";const periodMatch=periodText.match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/);
        if(periodMatch){
          const start=new Date(`${periodMatch[1]}T00:00:00`),end=new Date(`${periodMatch[2]}T00:00:00`);
          matrix.forEach((headerRow,index)=>{const userLabel=headerRow.findIndex(v=>key(v).startsWith("userid"));const nameLabel=headerRow.findIndex(v=>key(v)==="nama"||key(v)==="name");if(userLabel<0||nameLabel<0)return;const rawId=clean(headerRow[userLabel+1]),name=clean(headerRow[nameLabel+1]);const employeeNo=resolveEmployeeNo(name);
            const nextHeader=matrix.findIndex((row,rowIndex)=>rowIndex>index&&row.some(v=>key(v).startsWith("userid")));const blockEnd=nextHeader>index?nextHeader:Math.min(matrix.length,index+6);const blockRows=matrix.slice(index+1,blockEnd);
            const dayRow=blockRows.find(row=>row.filter(value=>{const day=Number(clean(value));return Number.isInteger(day)&&day>=1&&day<=31}).length>=3)||matrix[index+1]||[];
            const dayIndex=matrix.indexOf(dayRow);const punchRows=matrix.slice(Math.max(index+1,dayIndex+1),blockEnd).filter(row=>row.some(value=>(clean(value).match(/\d{1,2}:\d{2}/g)||[]).length>0));
            if(!employeeNo)fallbackFingerprintNames.add(name||`ID ${rawId}`);let cursor=new Date(start);
            for(let c=0;c<dayRow.length&&cursor<=end;c++){const day=Number(clean(dayRow[c]));if(!day)continue;while(cursor<=end&&cursor.getDate()!==day)cursor.setDate(cursor.getDate()+1);if(cursor>end)break;const punches=punchRows.flatMap(row=>clean(row[c]).match(/\d{1,2}:\d{2}/g)||[]).sort();if(punches.length)rows.push({employee_no:employeeNo||"",fingerprint_no:rawId,attendance_date:localDateKey(cursor),first_in:timeValue(punches[0]),last_out:punches.length>1?timeValue(punches[punches.length-1]):"",status:"present",source_note:`Impor semua baris mesin ${file.name}  ID ${rawId}`});cursor.setDate(cursor.getDate()+1)}
          });
          // NOVHA/NOVA dan SARAI adalah tenaga freelance tanpa kewajiban fingerprint.
          // Setiap impor periode mengisi hari yang masih kosong dengan jadwal tetap.
          const freelanceEmployees=employees.filter(employee=>{const name=key(employee.full_name);return name.startsWith("novha")||name.startsWith("nova")||name.startsWith("sarai")});
          for(const employee of freelanceEmployees){
            for(let date=new Date(start);date<=end;date.setDate(date.getDate()+1)){
              const weekday=date.getDay();if(weekday===0)continue;
              rows.push({employee_no:employee.employee_no,attendance_date:localDateKey(date),first_in:"08:30",last_out:weekday===6?"14:00":"17:00",status:"present",source_note:"Kehadiran default freelance  SeninJumat 08.3017.00  Sabtu 08.3014.00"});
            }
          }          const executiveEmployees=employees.filter(employee=>employee.always_present);
          const importedDates=Array.from(new Set(rows.map(row=>String(row.attendance_date||"")).filter(Boolean)));
          for(const employee of executiveEmployees){
            for(const attendanceDate of importedDates){
              const workDate=new Date(`${attendanceDate}T00:00:00`);if(workDate.getDay()===0)continue;
              rows.push({employee_no:employee.employee_no,attendance_date:attendanceDate,first_in:"",last_out:"",status:"present",source_note:"Kehadiran payroll-only pimpinan  H"});
            }
          }
        }
        if(!rows.length){
          const headerIndex=matrix.findIndex(r=>r.some(c=>key(c)==="nama")||r.some(c=>key(c)==="name"));if(headerIndex<0)throw new Error("Baris identitas Nama/User ID tidak ditemukan pada laporan mesin.");const headers=matrix[headerIndex].map(key);const col=(...names:string[])=>headers.findIndex(h=>names.some(n=>h.includes(n)));const nameCol=col("nama","name"),nikCol=col("nik","nomorinduk","idkaryawan","userid","noid"),dateCol=col("tanggalkehadiran","tanggal","datetime","waktu","catatankehadiran"),inCol=col("jammasuk","masuk","checkin"),outCol=col("jamkeluar","keluar","checkout");if(nameCol<0||dateCol<0)throw new Error("Format blok dikenali tetapi tidak ada catatan jam yang dapat diimpor.");matrix.slice(headerIndex+1).forEach(r=>{const name=clean(r[nameCol]);const rawNik=nikCol>=0?clean(r[nikCol]).toUpperCase():"";const employeeNo=employeeNos.has(rawNik)?rawNik:resolveEmployeeNo(name);const date=dateValue(r[dateCol]);if(!date){unsupported++;return}if(!employeeNo)fallbackFingerprintNames.add(name||`ID ${rawNik}`);rows.push({employee_no:employeeNo||"",fingerprint_no:rawNik,attendance_date:date,first_in:inCol>=0?timeValue(r[inCol]):"",last_out:outCol>=0?timeValue(r[outCol]):"",status:"present",source_note:`Impor ${file.name}`})});
        }
        if(!rows.length)throw new Error("Tidak ada jam masuk/keluar yang dapat dibaca dari file ini.");
      }
  return { rows, unsupported, aliases: Array.from(aliasMatches), fallbacks: Array.from(fallbackFingerprintNames) };
}
