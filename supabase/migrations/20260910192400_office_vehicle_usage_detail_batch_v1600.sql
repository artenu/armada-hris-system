-- RPC batch untuk unduh PDF gabungan seluruh pemakaian mobil kantor dalam 1 periode
-- (dipakai tombol "Unduh PDF detail semua pemakaian" di tab Riwayat & Rekap, admin/direktur).
create or replace function public.get_office_vehicle_usage_detail_batch(p_year integer, p_month integer)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_is_admin boolean := public.is_super_admin() or public.has_role('function_admin'::app_role, 'HCGA') or public.is_director();
  v_result jsonb;
begin
  if not v_is_admin then
    raise exception 'Akses ditolak.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', u.id,
    'vehicle', jsonb_build_object('plate_number', ov.plate_number, 'brand_model', ov.brand_model, 'color', ov.color),
    'employee_name', e.full_name,
    'employee_no', e.employee_no,
    'purpose', u.purpose,
    'status', u.status,
    'started_at', u.started_at,
    'ended_at', u.ended_at,
    'km_start', u.km_start,
    'km_end', u.km_end,
    'fuel_start', u.fuel_start,
    'fuel_end', u.fuel_end,
    'tire_psi_start', u.tire_psi_start,
    'tire_psi_end', u.tire_psi_end,
    'checklist_start', u.checklist_start,
    'checklist_end', u.checklist_end,
    'fuel_purchased', u.fuel_purchased,
    'fuel_purchase_amount', u.fuel_purchase_amount,
    'fuel_purchase_photo', u.fuel_purchase_photo,
    'body_photos_start', u.body_photos_start,
    'body_photos_end', u.body_photos_end
  ) order by u.started_at asc), '[]'::jsonb)
  into v_result
  from public.office_vehicle_usages u
  join public.office_vehicles ov on ov.id = u.vehicle_id
  join public.employees e on e.id = u.employee_id
  where extract(year from u.started_at) = p_year
    and extract(month from u.started_at) = p_month;

  return v_result;
end;
$function$;
