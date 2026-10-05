-- V17.1: fix bug where the "Pewawancara HCGA" dropdown in interview scoring
-- setup showed the exact same full employee list as "Pewawancara User /
-- Teknis". User asked that the HCGA dropdown only show employees whose
-- JABATAN (position title) is HCGA-related (e.g. "STAFF HCGA", "SPV HCGA") -
-- not merely anyone who happens to sit in the HCGA department (which would
-- wrongly include e.g. an office boy assigned there with no HCGA title).
--
-- list_hcga_employee_options() previously only exposed `department`, not
-- position/jabatan, so the client had no field to filter on. Add
-- `position_name` to the result so RecruitmentModule.tsx's ScoringPanel can
-- filter client-side with `position_name ilike '%hcga%'`.

drop function if exists public.list_hcga_employee_options();

create or replace function public.list_hcga_employee_options()
returns table(id uuid, full_name text, employee_no text, department text, position_name text)
language sql
security definer
set search_path to 'public'
as $function$
  select e.id, e.full_name, e.employee_no, d.name as department, p.name as position_name
  from public.employees e
  left join public.positions p on p.id = e.position_id
  left join public.divisions dv on dv.id = p.division_id
  left join public.departments d on d.id = dv.department_id
  where (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director())
    and e.status = 'active'
  order by e.full_name;
$function$;
