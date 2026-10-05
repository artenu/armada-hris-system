-- Allow a payroll run's LPJ (Laporan Pertanggungjawaban) report to be superseded
-- ("Digantikan") instead of silently reused, when a PAID payroll is reopened for
-- correction. History is preserved: the old report row + its attachments stay in
-- place, just flagged, and HCGA issues a fresh report after the corrected payroll
-- is paid again.

alter table public.payroll_accountability_reports
  add column if not exists version_no integer not null default 1,
  add column if not exists superseded_at timestamptz,
  add column if not exists superseded_reason text;

-- Replace the old "one report per run, ever" unique constraint with a partial
-- unique index: only one ACTIVE (non-superseded) report per payroll_run_id.
-- Superseded rows are kept as history and no longer collide.
alter table public.payroll_accountability_reports
  drop constraint if exists payroll_accountability_reports_payroll_run_id_key;

create unique index if not exists payroll_accountability_reports_active_run_uidx
  on public.payroll_accountability_reports (payroll_run_id)
  where superseded_at is null;

create index if not exists payroll_accountability_reports_run_idx
  on public.payroll_accountability_reports (payroll_run_id);

create or replace function public.reopen_paid_payroll_for_revision(p_run_id uuid, p_reason text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_run public.payroll_runs%rowtype;
  v_count int;
  v_gross numeric;
  v_ded numeric;
  v_tax numeric;
  v_net numeric;
  v_snapshot jsonb;
  v_prior_paid_at timestamptz;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Akses payroll ditolak';
  end if;
  if length(trim(coalesce(p_reason,''))) < 10 then
    raise exception 'Alasan revisi wajib diisi minimal 10 karakter';
  end if;

  select * into v_run from public.payroll_runs where id = p_run_id for update;
  if v_run.id is null then
    raise exception 'Payroll tidak ditemukan';
  end if;
  if v_run.status <> 'paid' or v_run.paid_at is null then
    raise exception 'Hanya payroll berstatus PAID yang dapat dibuka lewat fungsi ini. Gunakan Buka Revisi biasa untuk payroll berstatus approved.';
  end if;

  v_prior_paid_at := v_run.paid_at;

  select count(*), coalesce(sum(gross_income),0), coalesce(sum(total_deduction),0),
         coalesce(sum(pph21_amount),0), coalesce(sum(net_pay),0),
         coalesce(jsonb_agg(to_jsonb(x) order by employee_id),'[]'::jsonb)
    into v_count, v_gross, v_ded, v_tax, v_net, v_snapshot
  from public.payroll_employee_results x
  where payroll_run_id = p_run_id;

  -- action tetap 'reopened' agar sesuai payroll_run_history_action_check;
  -- konteks "dibuka dari PAID" tersimpan di from_status='paid' dan di teks reason.
  insert into public.payroll_run_history(
    payroll_run_id, version_no, action, from_status, to_status, reason,
    employee_count, gross_total, deduction_total, pph21_total, net_total,
    result_snapshot, actor_user_id
  ) values (
    p_run_id, v_run.version_no, 'reopened', 'paid', 'revision',
    format('[Sebelumnya berstatus PAID pada %s] %s', to_char(v_prior_paid_at, 'YYYY-MM-DD HH24:MI'), trim(p_reason)),
    v_count, v_gross, v_ded, v_tax, v_net, v_snapshot, auth.uid()
  );

  -- V16.10: tandai LPJ yang sudah terbit untuk run ini sebagai "Digantikan" --
  -- laporan & lampiran lama tetap tersimpan sebagai riwayat, tapi tidak lagi
  -- dianggap versi berlaku begitu payroll dibuka ulang untuk dikoreksi.
  update public.payroll_accountability_reports
     set superseded_at = now(),
         superseded_reason = format('Payroll dibuka ulang dari status PAID pada %s untuk revisi (alasan: %s)', to_char(v_prior_paid_at, 'YYYY-MM-DD HH24:MI'), trim(p_reason))
   where payroll_run_id = p_run_id
     and superseded_at is null;

  update public.payroll_runs
     set status = 'revision',
         version_no = version_no + 1,
         revision_reason = trim(p_reason),
         reopened_at = now(),
         reopened_by = auth.uid(),
         approved_at = null,
         approved_by = null,
         paid_at = null,
         paid_by = null,
         workflow_step = 'reviewing'
   where id = p_run_id;

  return jsonb_build_object(
    'id', p_run_id,
    'status', 'revision',
    'version', v_run.version_no + 1,
    'prior_paid_at', v_prior_paid_at
  );
end;
$function$;
