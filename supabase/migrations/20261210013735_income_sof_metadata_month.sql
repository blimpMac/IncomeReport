create or replace function public.income_sof_metadata_month(
  p_month date,
  p_company text default 'Greenlight Power Inc.'
)
returns table (
  sof_key text,
  sof_base text,
  project_client text,
  memo_description text,
  memo_date date,
  memo_entries bigint
)
language sql
stable
security invoker
set search_path to 'public'
as $function$
with bounds as (
  select date_trunc('month', p_month)::date as start_date,
         (date_trunc('month', p_month) + interval '1 month')::date as end_date
),
filtered as (
  select coalesce(nullif(trim(t.sof_key), ''), nullif(trim(t.sof_base), ''), 'UNASSIGNED') as sof_key,
         nullif(trim(t.sof_base), '') as sof_base,
         nullif(trim(t.project_group), '') as project_client,
         nullif(trim(t.memo), '') as memo, t.transaction_date, t.id
  from public.income_all_transactions t cross join bounds b
  where t.company = p_company and t.transaction_date >= b.start_date and t.transaction_date < b.end_date
),
aggregated as (
  select f.sof_key, f.sof_base,
    string_agg(distinct f.project_client, ' / ' order by f.project_client)
      filter (where f.project_client is not null and lower(f.project_client) <> 'unclassified') as project_client,
    (array_agg(f.memo order by f.transaction_date desc, f.id desc) filter (where f.memo is not null))[1] as memo_description,
    max(f.transaction_date) filter (where f.memo is not null) as memo_date,
    count(*) filter (where f.memo is not null)::bigint as memo_entries
  from filtered f group by f.sof_key, f.sof_base
)
select a.sof_key, a.sof_base, a.project_client, a.memo_description, a.memo_date,
       coalesce(a.memo_entries, 0)::bigint
from aggregated a order by a.sof_base nulls last, a.sof_key;
$function$;
revoke all on function public.income_sof_metadata_month(date, text) from public, anon;
grant execute on function public.income_sof_metadata_month(date, text) to authenticated;