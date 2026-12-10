create or replace function public.income_monthly_division_sof_counts(
  p_start_date date,
  p_end_date date,
  p_company text default 'Greenlight Power Inc.'
)
returns table (month date, division text, sof_count bigint)
language sql stable security invoker
set search_path to 'public'
as $function$
with categorized as (
  select
    date_trunc('month', t.transaction_date)::date as month,
    case
      when upper(coalesce(t.division, '')) like '%SUPPLY%' then 'Supply'
      when upper(coalesce(t.division, '')) like '%EWOR%' then 'Eworks'
      when upper(coalesce(t.division, '')) like '%CIVIL%' then 'Civilworks'
      when upper(coalesce(t.division, '')) like '%SERVIC%' then 'Service'
      else null
    end as division,
    coalesce(nullif(trim(t.sof_key), ''), nullif(trim(t.sof_base), '')) as sof_identity
  from public.income_all_transactions t
  where t.company = p_company
    and t.transaction_date >= p_start_date
    and t.transaction_date < p_end_date
)
select c.month, c.division, count(distinct c.sof_identity)::bigint as sof_count
from categorized c
where c.division is not null and c.sof_identity is not null
group by c.month, c.division
order by c.month,
  case c.division when 'Supply' then 1 when 'Eworks' then 2 when 'Civilworks' then 3 when 'Service' then 4 else 5 end;
$function$;

revoke all on function public.income_monthly_division_sof_counts(date, date, text) from public, anon;
grant execute on function public.income_monthly_division_sof_counts(date, date, text) to authenticated;
comment on function public.income_monthly_division_sof_counts(date, date, text) is
  'Read-only monthly distinct SOF/project counts by Supply, Eworks, Civilworks, and Service division for the Financial Monitor chart.';