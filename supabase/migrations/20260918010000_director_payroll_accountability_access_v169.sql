
-- Direktur mendapat akses BACA SAJA (read-only) ke Laporan Pertanggungjawaban Gaji (LPJ)
-- yang sudah diterbitkan HCGA, agar bisa dilihat/dicetak lewat menu "Laporan Eksekutif".
-- Direktur tidak boleh membuat/mengubah laporan atau lampiran (tetap kewenangan HCGA),
-- sehingga policy ini SELECT-only, terpisah dari policy admin (ALL) yang sudah ada.

create policy payroll_accountability_reports_director_read
  on public.payroll_accountability_reports
  for select
  using (public.is_director());

create policy payroll_accountability_attachments_director_read
  on public.payroll_accountability_attachments
  for select
  using (public.is_director());

create policy payroll_accountability_storage_director_read
  on storage.objects
  for select
  using (bucket_id = 'payroll-accountability-files' and public.is_director());

-- RPC minimal khusus Direktur: hanya NIK/nama/perusahaan/netto per karyawan (TANPA
-- rekening bank dan TANPA PPh 21 per orang), sesuai batas akses Direktur yang sudah
-- berlaku di menu Laporan Eksekutif lainnya. Ringkasan agregat (total bruto/PPh/netto)
-- sudah tersedia dari get_director_payroll_final() dan tidak perlu diulang di sini.
create or replace function public.get_director_payroll_accountability_rows(p_payroll_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.is_director() then
    raise exception 'Akses Direktur diperlukan';
  end if;

  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.company, x.employee_no) from (
      select
        coalesce(e.employee_no, r.source_employee_no) employee_no,
        e.full_name,
        coalesce(c.name, '-') company,
        r.net_pay
      from public.payroll_employee_results r
      left join public.employees e on e.id = r.employee_id
      left join public.companies c on c.id = r.company_id
      where r.payroll_run_id = p_payroll_run_id
    ) x
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.get_director_payroll_accountability_rows(uuid) to authenticated;
