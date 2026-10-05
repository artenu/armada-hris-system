-- ============================================================
-- Bugfix (26 Sep 2026): Tahap 2 "Tetapkan Kebijakan" menampilkan Deposit
-- (dan BPJS Kesehatan/TK untuk karyawan baru) sebagai 0/Tidak Dipotong,
-- padahal karyawan yang bersangkutan punya Rekening Deposit aktif
-- (employee_deposit_accounts) atau basis BPJS di Kompensasi. Root cause:
-- baik clone_payroll_from_previous() (menyalin payroll bulan sebelumnya
-- ke draft baru) maupun apply_payroll_roster() (menambah karyawan baru
-- ke roster draft) TIDAK PERNAH mengisi kolom deposit_amount/
-- bpjs_health_amount/bpjs_employment_amount saat baris payroll_employee_
-- results pertama kali dibuat -- kolom-kolom itu baru diisi belakangan
-- oleh calculate_payroll_workflow(), yang jalan SETELAH Tahap 2. Akibatnya
-- Tahap 2 selalu menampilkan nilai kosong/0 untuk kolom-kolom ini, dan
-- kalau HCGA menekan "Tetapkan Kebijakan & Lanjutkan" dengan tampilan itu
-- apa adanya, nilai 0 tsb TERKUNCI permanen ke payroll_employee_period_
-- controls.deposit_override untuk periode itu (lihat save_payroll_policy_
-- choices), sehingga potongan deposit karyawan batal walau rekeningnya aktif.
--
-- Perbaikan: kedua fungsi di atas sekarang mengisi ketiga kolom itu saat
-- baris dibuat, memakai rantai resolusi yang SAMA dengan
-- calculate_payroll_workflow (Rekening Deposit aktif -> Kompensasi.
-- monthly_deposit -> 0; BPJS dari Kompensasi.bpjs_health_base/
-- bpjs_employment_base x tarif karyawan 1%/2%). Data payroll run yang
-- sedang berjalan (periode 26 Agu - 25 Sep 2026) sudah diperbaiki manual
-- lewat UPDATE terpisah sebelum migration ini dibuat.
-- ============================================================

create or replace function public.clone_payroll_from_previous(p_source_run_id uuid, p_target_start date, p_target_end date)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_source public.payroll_runs%rowtype;v_target uuid;v_count integer;v_start date;v_end date;
begin
 if not(public.is_super_admin()or public.has_role('function_admin'::public.app_role,'HCGA'))then raise exception'Akses payroll ditolak';end if;
 select*into v_source from public.payroll_runs where id=p_source_run_id and status<>'cancelled';
 if v_source.id is null then raise exception'Payroll sumber tidak ditemukan';end if;
 -- Backend is authoritative: caller date/timezone can never shift the 26-25 cycle.
 v_start:=(v_source.period_start+interval'1 month')::date;
 v_end:=(v_source.period_end+interval'1 month')::date;
 if extract(day from v_start)<>26 or extract(day from v_end)<>25 then raise exception'Payroll sumber bukan periode standar 26-25';end if;
 insert into public.payroll_runs(period_start,period_end,status,source_ref)
 values(v_start,v_end,'draft','COPY:'||v_source.id::text||' | Periode baku 26-25')
 on conflict(period_start,period_end)do update set source_ref=excluded.source_ref where public.payroll_runs.status='draft'
 returning id into v_target;
 if v_target is null then raise exception'Payroll target sudah diproses dan tidak boleh ditimpa';end if;
 insert into public.employee_compensations(
   employee_id,base_gross,effective_from,source_payroll_run_id,note,created_by,
   base_salary,attendance_allowance,fixed_allowance,meal_allowance,
   bpjs_health_base,bpjs_employment_base,monthly_deposit,meal_daily,variable_allowance,recurring_deduction
 )
 select
   per.employee_id,
   coalesce(nullif(per.monthly_gross,0),per.gross_income),
   v_start,
   v_source.id,
   'Baseline otomatis dari payroll '||v_source.period_start||' s.d. '||v_source.period_end,
   auth.uid(),
   coalesce(per.base_salary,0),
   coalesce(per.attendance_allowance,0),
   coalesce(per.fixed_allowance,0),
   coalesce(per.meal_allowance,0),
   prev.bpjs_health_base,prev.bpjs_employment_base,prev.monthly_deposit,prev.meal_daily,prev.variable_allowance,prev.recurring_deduction
 from public.payroll_employee_results per
 left join lateral(
   select ec.* from public.employee_compensations ec
   where ec.employee_id=per.employee_id and ec.effective_from<=v_source.period_end
     and(ec.effective_to is null or ec.effective_to>=v_source.period_start)
   order by ec.effective_from desc,ec.created_at desc limit 1
 ) prev on true
 where per.payroll_run_id=v_source.id
 on conflict(employee_id,effective_from)do update set
   base_gross=excluded.base_gross,source_payroll_run_id=excluded.source_payroll_run_id,note=excluded.note,
   base_salary=excluded.base_salary,attendance_allowance=excluded.attendance_allowance,
   fixed_allowance=excluded.fixed_allowance,meal_allowance=excluded.meal_allowance,
   bpjs_health_base=coalesce(excluded.bpjs_health_base,public.employee_compensations.bpjs_health_base),
   bpjs_employment_base=coalesce(excluded.bpjs_employment_base,public.employee_compensations.bpjs_employment_base),
   monthly_deposit=coalesce(excluded.monthly_deposit,public.employee_compensations.monthly_deposit),
   meal_daily=coalesce(excluded.meal_daily,public.employee_compensations.meal_daily),
   variable_allowance=coalesce(excluded.variable_allowance,public.employee_compensations.variable_allowance),
   recurring_deduction=coalesce(excluded.recurring_deduction,public.employee_compensations.recurring_deduction);
 insert into public.payroll_employee_results(payroll_run_id,employee_id,company_id,gross_income,pph21_amount,net_pay,bank_name,bank_account_no,monthly_gross,daily_rate,payable_days,standard_work_days,proration_basis,inactive_date_snapshot,calculation_note,deposit_amount,bpjs_health_amount,bpjs_employment_amount)
 select
   v_target,per.employee_id,per.company_id,per.gross_income,per.pph21_amount,per.net_pay,per.bank_name,per.bank_account_no,per.monthly_gross,per.daily_rate,
   fresh.payable_days,coalesce(per.standard_work_days,26),fresh.basis,emp.inactive_date,
   'Salinan payroll sebelumnya (termasuk PPh 21). '||coalesce(per.calculation_note,''),
   coalesce(
     (select a.amount_per_period from public.employee_deposit_accounts a
      where a.employee_id=per.employee_id and a.status='active'
        and(a.start_period is null or a.start_period<=v_end)
      limit 1),
     prev.monthly_deposit,0
   ),
   round(greatest(coalesce(prev.bpjs_health_base,0),0)*0.01,2),
   round(greatest(coalesce(prev.bpjs_employment_base,0),0)*0.02,2)
 from public.payroll_employee_results per
 join public.employees emp on emp.id=per.employee_id
 left join lateral(
   select ec.* from public.employee_compensations ec
   where ec.employee_id=per.employee_id and ec.effective_from<=v_source.period_end
     and(ec.effective_to is null or ec.effective_to>=v_source.period_start)
   order by ec.effective_from desc,ec.created_at desc limit 1
 ) prev on true
 cross join lateral(
   select
     case
       when emp.inactive_date=v_end then coalesce(per.standard_work_days,26)
       when emp.join_date between v_start and v_end
         or emp.inactive_date between v_start and v_end
       then least(coalesce(per.standard_work_days,26),greatest((
         select count(*)::numeric from public.attendance_daily ad
         where ad.employee_id=emp.id
           and ad.attendance_date between greatest(v_start,emp.join_date)
             and least(v_end,coalesce(emp.inactive_date,v_end))
           and coalesce(ad.payable_day,0)>0
       ),0))
       else coalesce(per.standard_work_days,26)
     end as payable_days,
     case
       when emp.join_date between v_start and v_end then'new_hire'
       when emp.inactive_date=v_end then'full_month_exit_on_cutoff'
       when emp.inactive_date between v_start and v_end then'mid_period_exit'
       else'full_period'
     end as basis
 )as fresh
 where per.payroll_run_id=v_source.id
 on conflict(payroll_run_id,employee_id)do update set company_id=excluded.company_id,gross_income=excluded.gross_income,pph21_amount=excluded.pph21_amount,net_pay=excluded.net_pay,bank_name=excluded.bank_name,bank_account_no=excluded.bank_account_no,monthly_gross=excluded.monthly_gross,daily_rate=excluded.daily_rate,payable_days=excluded.payable_days,standard_work_days=excluded.standard_work_days,proration_basis=excluded.proration_basis,inactive_date_snapshot=excluded.inactive_date_snapshot,calculation_note=excluded.calculation_note,deposit_amount=excluded.deposit_amount,bpjs_health_amount=excluded.bpjs_health_amount,bpjs_employment_amount=excluded.bpjs_employment_amount;
 get diagnostics v_count=row_count;
 return jsonb_build_object('source_run_id',v_source.id,'target_run_id',v_target,'employee_count',v_count,'period_start',v_start,'period_end',v_end,'status','draft');
end $function$;

create or replace function public.apply_payroll_roster(p_run_id uuid, p_included_employee_ids uuid[])
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  v_run public.payroll_runs%rowtype;
  v_standard_days numeric;
  v_removed_count integer := 0;
  v_added_count integer := 0;
  v_employee_count integer := 0;
  v_gross numeric := 0;
  v_net numeric := 0;
begin
  if not (
    public.is_super_admin()
    or public.has_role('function_admin'::public.app_role, 'HCGA')
  ) then
    raise exception 'Akses payroll ditolak';
  end if;

  select payroll_run.*
  into v_run
  from public.payroll_runs as payroll_run
  where payroll_run.id = p_run_id
  for update;

  if v_run.id is null then
    raise exception 'Payroll tidak ditemukan';
  end if;

  if v_run.status not in ('draft', 'revision') then
    raise exception 'Roster terkunci karena payroll bukan Draft/Revisi';
  end if;

  if coalesce(v_run.workflow_step, 'copied') not in (
    'policy_set',
    'roster_checked'
  ) then
    raise exception 'Selesaikan penetapan PPh dan potongan sebelum menerapkan roster';
  end if;

  select coalesce(payroll_policy.standard_work_days, 26)
  into v_standard_days
  from public.payroll_policies as payroll_policy
  where payroll_policy.code = 'DEFAULT'
  limit 1;

  v_standard_days := coalesce(v_standard_days, 26);

  -- Karyawan yang tidak dicentang dikeluarkan dari draft periode ini saja.
  -- Master karyawan dan histori payroll periode sebelumnya tidak berubah.
  delete from public.payroll_employee_results as payroll_result
  where payroll_result.payroll_run_id = p_run_id
    and not (
      payroll_result.employee_id = any(
        coalesce(p_included_employee_ids, array[]::uuid[])
      )
    );
  get diagnostics v_removed_count = row_count;

  -- Tambahkan karyawan layak yang dicentang tetapi belum ada pada draft.
  insert into public.payroll_employee_results (
    payroll_run_id,
    employee_id,
    company_id,
    base_salary,
    attendance_allowance,
    fixed_allowance,
    meal_allowance,
    monthly_gross,
    daily_rate,
    payable_days,
    standard_work_days,
    prorated_gross,
    gross_income,
    total_deduction,
    net_pay,
    bank_name,
    bank_account_no,
    proration_basis,
    inactive_date_snapshot,
    calculation_note,
    deposit_amount,
    bpjs_health_amount,
    bpjs_employment_amount
  )
  select
    p_run_id,
    employee.id,
    employee.company_id,
    coalesce(compensation.base_salary, compensation.base_gross, 0),
    coalesce(compensation.attendance_allowance, 0),
    coalesce(compensation.fixed_allowance, 0),
    coalesce(compensation.meal_allowance, 0),
    calculated_amount.monthly_gross,
    round(calculated_amount.monthly_gross / nullif(v_standard_days, 0), 2),
    payable.payable_days,
    v_standard_days,
    round(
      calculated_amount.monthly_gross
        * payable.payable_days
        / nullif(v_standard_days, 0),
      2
    ),
    round(
      calculated_amount.monthly_gross
        * payable.payable_days
        / nullif(v_standard_days, 0),
      2
    ),
    round(
      coalesce(compensation.recurring_deduction, 0)
        + deposit_calc.deposit_amount
        + bpjs_calc.bpjs_health_amount
        + bpjs_calc.bpjs_employment_amount,
      2
    ),
    greatest(
      round(
        calculated_amount.monthly_gross
          * payable.payable_days
          / nullif(v_standard_days, 0),
        2
      ) - (
        coalesce(compensation.recurring_deduction, 0)
          + deposit_calc.deposit_amount
          + bpjs_calc.bpjs_health_amount
          + bpjs_calc.bpjs_employment_amount
      ),
      0
    ),
    employee.bank_name,
    employee.bank_account_no,
    case
      when employee.join_date between v_run.period_start and v_run.period_end
        then 'new_hire'
      when employee.inactive_date = v_run.period_end
        then 'full_month_exit_on_cutoff'
      when employee.inactive_date between v_run.period_start and v_run.period_end
        then 'mid_period_exit'
      else 'full_period'
    end,
    employee.inactive_date,
    case
      when employee.join_date between v_run.period_start and v_run.period_end
        then 'Ditambahkan saat validasi roster; KB sejak '
          || to_char(employee.join_date, 'DD/MM/YYYY')
      when employee.inactive_date between v_run.period_start and v_run.period_end
        then 'Dipertahankan sampai hari kerja terakhir '
          || to_char(employee.inactive_date, 'DD/MM/YYYY')
      else 'Ditambahkan saat validasi roster'
    end,
    deposit_calc.deposit_amount,
    bpjs_calc.bpjs_health_amount,
    bpjs_calc.bpjs_employment_amount
  from public.employees as employee
  left join lateral (
    select employee_compensation.*
    from public.employee_compensations as employee_compensation
    where employee_compensation.employee_id = employee.id
      and employee_compensation.effective_from <= v_run.period_end
      and (
        employee_compensation.effective_to is null
        or employee_compensation.effective_to >= v_run.period_start
      )
    order by employee_compensation.effective_from desc
    limit 1
  ) as compensation on true
  cross join lateral (
    select
      coalesce(compensation.base_salary, compensation.base_gross, 0)
      + coalesce(compensation.attendance_allowance, 0)
      + coalesce(compensation.fixed_allowance, 0)
      + coalesce(compensation.meal_allowance, 0)
      + coalesce(compensation.variable_allowance, 0) as monthly_gross
  ) as calculated_amount
  cross join lateral (
    select
      case
        when employee.inactive_date = v_run.period_end
          then v_standard_days
        when employee.join_date between v_run.period_start and v_run.period_end
          or employee.inactive_date between v_run.period_start and v_run.period_end
        then least(
          v_standard_days,
          greatest(
            (
              select count(*)::numeric
              from generate_series(
                greatest(v_run.period_start, employee.join_date),
                least(v_run.period_end, coalesce(employee.inactive_date, v_run.period_end)),
                interval '1 day'
              ) as gs(d)
              where extract(dow from gs.d) <> 0
            ),
            0
          )
        )
        else v_standard_days
      end as payable_days
  ) as payable
  cross join lateral (
    select coalesce(
      (select a.amount_per_period from public.employee_deposit_accounts a
       where a.employee_id = employee.id and a.status = 'active'
         and (a.start_period is null or a.start_period <= v_run.period_end)
       limit 1),
      compensation.monthly_deposit, 0
    ) as deposit_amount
  ) as deposit_calc
  cross join lateral (
    select
      round(greatest(coalesce(compensation.bpjs_health_base, 0), 0) * 0.01, 2) as bpjs_health_amount,
      round(greatest(coalesce(compensation.bpjs_employment_base, 0), 0) * 0.02, 2) as bpjs_employment_amount
  ) as bpjs_calc
  where employee.id = any(
      coalesce(p_included_employee_ids, array[]::uuid[])
    )
    and employee.join_date <= v_run.period_end
    and (
      employee.inactive_date is null
      or employee.inactive_date >= v_run.period_start
    )
    and not exists (
      select 1
      from public.payroll_employee_results as existing_result
      where existing_result.payroll_run_id = p_run_id
        and existing_result.employee_id = employee.id
    );
  get diagnostics v_added_count = row_count;

  -- Langsung tandai tahap roster selesai.
  -- Perhitungan potongan/absensi sengaja tidak dipanggil di sini.
  update public.payroll_runs as payroll_run
  set workflow_step = 'roster_checked'
  where payroll_run.id = p_run_id;

  insert into public.payroll_run_history (
    payroll_run_id,
    version_no,
    action,
    from_status,
    to_status,
    reason,
    actor_user_id
  )
  values (
    v_run.id,
    coalesce(v_run.version_no, 1),
    'roster_validated',
    v_run.status,
    v_run.status,
    format(
      'Validasi roster: %s ditambahkan, %s dikeluarkan',
      v_added_count,
      v_removed_count
    ),
    auth.uid()
  );

  select
    count(*)::integer,
    coalesce(sum(payroll_result.gross_income), 0),
    coalesce(sum(payroll_result.net_pay), 0)
  into
    v_employee_count,
    v_gross,
    v_net
  from public.payroll_employee_results as payroll_result
  where payroll_result.payroll_run_id = p_run_id;

  return jsonb_build_object(
    'added', v_added_count,
    'removed', v_removed_count,
    'employee_count', v_employee_count,
    'gross', v_gross,
    'net', v_net,
    'workflow_step', 'roster_checked'
  );
end;
$function$;
