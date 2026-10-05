-- Bug 26 Sep 2026 (V17.27): set_payroll_payment_decision() sebelumnya menimpa langsung
-- kolom payroll_employee_results.total_deduction/net_pay setiap kali baris ditandai
-- "Ditahan" (total_deduction dipaksa = gross_income penuh, net_pay dipaksa = 0), lalu
-- ketika baris yang sama disetujui kembali ("Dibayar"), fungsi ini membaca ULANG
-- x.total_deduction/x.net_pay (yang sudah rusak akibat penahanan sebelumnya) sebagai
-- "nilai sistem" -- akibatnya Netto Disetujui bisa permanen tersangkut di Rp 0 walau
-- karyawan sudah dicentang Dibayar, dan kolom Total Potongan tidak lagi mencerminkan
-- jumlah PPh21+BPJS+Deposit+Kasbon+Absensi yang sebenarnya (ditemukan langsung oleh
-- user di layar "Pratinjau & Persetujuan Pembayaran": VERONIKA dicentang "Dibayar"
-- tapi Netto Disetujui tetap Rp 0, dan Total Potongan seluruh baris sama dengan Bruto
-- Aktual walau kolom Kasbon/Absensi/PPh21/BPJS/Deposit masing-masing menunjukkan 0/nilai
-- kecil yang tidak sinkron).
--
-- Root cause: payroll_employee_results.total_deduction/net_pay seharusnya HANYA PERNAH
-- ditulis oleh calculate_payroll_workflow() (perhitungan resmi). set_payroll_payment_decision
-- ikut menulisi kolom yang sama untuk merepresentasikan status Ditahan/override manual,
-- sehingga kolom itu berhenti jadi sumber kebenaran murni begitu status berubah-ubah.
--
-- Perbaikan: payroll_employee_results TIDAK LAGI disentuh sama sekali oleh fungsi
-- keputusan pembayaran. Nilai "efektif" (memperhitungkan status Ditahan/override manual)
-- sekarang dihitung HANYA saat dibaca, lewat view payroll_admin_detail dan hasil jsonb
-- RPC ini -- bukan ditulis balik ke tabel sumber, sehingga toggle Dibayar/Ditahan
-- berulang kali tidak akan pernah lagi merusak angka yang sebenarnya.
--
-- Data pada payroll run yang sedang berjalan (periode 26 Agu-25 Sep 2026, sudah rusak
-- akibat bug ini sebelum migrasi ini ditulis) diperbaiki langsung lewat UPDATE terpisah
-- (bukan bagian dari migrasi ini) yang menghitung ulang total_deduction/net_pay dari
-- komponen aslinya (cash_advance+attendance_deduction+pph21_amount+bpjs_health_amount+
-- bpjs_employment_amount+deposit_amount), sekaligus menyegarkan payroll_payment_decisions
-- .system_net_pay/.system_total_deduction yang ikut terkontaminasi untuk baris yang
-- sempat ditahan lalu disetujui ulang (kasus VERONIKA/DIR-002).

create or replace view public.payroll_admin_detail as
select x.id,
    x.payroll_run_id,
    r.period_start,
    r.period_end,
    r.status,
    e.employee_no,
    e.full_name,
    e.ptkp_code,
    c.name as company,
    p.name as "position",
    x.base_salary,
    x.attendance_allowance,
    x.fixed_allowance,
    x.meal_allowance,
    x.monthly_gross,
    x.payable_days,
    x.prorated_gross,
    x.gross_income,
    x.cash_advance,
    x.attendance_deduction,
    x.pph21_amount,
    x.bpjs_health_amount,
    x.bpjs_employment_amount,
    x.deposit_amount,
    -- Total potongan SELALU mencerminkan jumlah komponen di atas (baik saat Ditahan
    -- maupun Dibayar) -- tidak lagi dipaksa jadi gross_income penuh saat Ditahan.
    (case when coalesce(d.approved, v.reviewed, false) and d.manual_net_pay is not null
           then greatest(round(coalesce(x.gross_income,0)-d.manual_net_pay,2),0)
         else x.total_deduction end)::numeric(18,2) as total_deduction,
    -- Netto disetujui = Rp0 selama baris masih Ditahan (belum dicentang Dibayar);
    -- begitu disetujui, memakai nilai manual override kalau ada, atau nilai sistem
    -- (x.net_pay, sekarang selalu murni dari calculate_payroll_workflow).
    (case when not coalesce(d.approved, v.reviewed, false) then 0
         when d.manual_net_pay is not null then round(d.manual_net_pay,2)
         else x.net_pay end)::numeric(18,2) as net_pay,
    x.late_occurrences,
    x.chargeable_late_occurrences,
    x.unpaid_absence_days,
    e.bank_name,
    e.bank_account_no,
    x.calculation_note,
    x.employee_id,
    x.proration_basis,
    e.join_date,
    e.inactive_date,
    x.arrears_amount,
    r.workflow_step,
    coalesce(d.approved, v.reviewed, false) as reviewed,
    x.standard_work_days,
    d.note as payment_note,
    d.manual_net_pay,
    d.system_net_pay,
    e.id_number
from public.payroll_employee_results x
join public.payroll_runs r on r.id = x.payroll_run_id
join public.employees e on e.id = x.employee_id
join public.companies c on c.id = x.company_id
join public.positions p on p.id = e.position_id
left join public.payroll_result_reviews v on v.payroll_result_id = x.id
left join public.payroll_payment_decisions d on d.payroll_result_id = x.id;

create or replace function public.set_payroll_payment_decision(p_result_id uuid, p_approved boolean, p_manual_net numeric default null, p_note text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  x public.payroll_employee_results%rowtype;
  r public.payroll_runs%rowtype;
  d public.payroll_payment_decisions%rowtype;
  effective_net numeric;
  effective_deduction numeric;
begin
  if not(public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Akses payroll ditolak';
  end if;
  select * into x from public.payroll_employee_results where id=p_result_id for update;
  select * into r from public.payroll_runs where id=x.payroll_run_id for update;
  if x.id is null or r.status not in('draft','revision') or r.workflow_step<>'reviewing' then
    raise exception 'Keputusan pembayaran hanya dapat diubah pada tahap pratinjau';
  end if;
  if p_manual_net is not null and (p_manual_net<0 or p_manual_net>coalesce(x.gross_income,0)) then
    raise exception 'Nilai manual harus antara Rp0 dan bruto aktual';
  end if;
  if p_manual_net is not null and length(trim(coalesce(p_note,'')))<5 then
    raise exception 'Catatan nilai manual minimal 5 karakter';
  end if;

  select * into d from public.payroll_payment_decisions where payroll_result_id=x.id;
  if d.payroll_result_id is null then
    insert into public.payroll_payment_decisions(
      payroll_result_id,approved,manual_net_pay,note,system_net_pay,system_total_deduction,updated_by
    ) values(
      x.id,p_approved,p_manual_net,nullif(trim(coalesce(p_note,'')),''),
      coalesce(x.net_pay,0),coalesce(x.total_deduction,0),auth.uid()
    ) returning * into d;
  else
    -- x.net_pay/x.total_deduction TIDAK PERNAH lagi ditimpa oleh fungsi ini (lihat bawah),
    -- jadi aman disegarkan ulang di sini setiap kali keputusan berubah -- selalu murni
    -- hasil calculate_payroll_workflow, tidak akan pernah lagi terkontaminasi oleh
    -- status Ditahan/Dibayar sebelumnya.
    update public.payroll_payment_decisions set
      approved=p_approved,
      manual_net_pay=case when p_approved then p_manual_net else null end,
      note=nullif(trim(coalesce(p_note,'')),''),
      system_net_pay=coalesce(x.net_pay,0),
      system_total_deduction=coalesce(x.total_deduction,0),
      updated_by=auth.uid(),updated_at=now()
    where payroll_result_id=x.id returning * into d;
  end if;

  effective_net:=case when not p_approved then 0 when p_manual_net is not null then round(p_manual_net,2) else d.system_net_pay end;
  effective_deduction:=case when not p_approved then coalesce(x.total_deduction,0)
    when p_manual_net is not null then greatest(round(coalesce(x.gross_income,0)-p_manual_net,2),0)
    else d.system_total_deduction end;

  -- PENTING: payroll_employee_results.net_pay/total_deduction TIDAK disentuh sama
  -- sekali di sini lagi -- itulah akar bug 26 Sep 2026. Kolom itu murni milik
  -- calculate_payroll_workflow; nilai efektif (Ditahan/override manual) hanya
  -- dihitung saat dibaca, lewat view payroll_admin_detail dan hasil jsonb ini.
  insert into public.payroll_result_reviews(payroll_result_id,reviewed,reviewed_by,reviewed_at,note)
  values(x.id,p_approved,auth.uid(),now(),nullif(trim(coalesce(p_note,'')),''))
  on conflict(payroll_result_id) do update set
    reviewed=excluded.reviewed,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at,note=excluded.note;

  return jsonb_build_object(
    'approved',p_approved,'net_pay',effective_net,'total_deduction',effective_deduction,
    'manual_net_pay',case when p_approved then p_manual_net else null end,
    'system_net_pay',d.system_net_pay
  );
end $function$;
