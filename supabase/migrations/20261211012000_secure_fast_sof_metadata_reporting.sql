-- Keep the SOF metadata RPC fast for authenticated browser requests.
-- The function is SECURITY DEFINER so base-table RLS is not re-evaluated for
-- every transaction row. It explicitly gates all reads on active E-WORKS access.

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
security definer
set search_path to 'public'
as $function$
with authorized_user as materialized (
  select auth.uid() as user_id
  where auth.uid() is not null
    and exists (
      select 1
      from public.income_app_access a
      where a.user_id = auth.uid()
        and a.is_active = true
    )
),
bounds as (
  select
    date_trunc('month', p_month)::date as start_date,
    (date_trunc('month', p_month) + interval '1 month')::date as end_date
),
monthly_memos as materialized (
  select
    coalesce(nullif(trim(t.sof_key), ''), nullif(trim(t.sof_base), ''), 'UNASSIGNED') as sof_key,
    nullif(trim(t.sof_base), '') as sof_base,
    nullif(trim(t.memo), '') as memo,
    t.transaction_date,
    t.id
  from authorized_user au
  join public.income_qb_uploads u
    on u.company = p_company
   and u.status = 'ready'
  join public.income_qb_transactions t
    on t.upload_id = u.id
  cross join bounds b
  where t.is_preferred
    and t.transaction_date >= b.start_date
    and t.transaction_date < b.end_date
),
monthly_sofs as (
  select distinct sof_key, sof_base
  from monthly_memos
),
project_clients as (
  select
    coalesce(nullif(trim(t.sof_key), ''), nullif(trim(t.sof_base), ''), 'UNASSIGNED') as sof_key,
    nullif(trim(t.sof_base), '') as sof_base,
    string_agg(
      distinct nullif(trim(t.project_group), ''),
      ' / ' order by nullif(trim(t.project_group), '')
    ) filter (
      where nullif(trim(t.project_group), '') is not null
        and lower(trim(t.project_group)) <> 'unclassified'
    ) as project_client
  from authorized_user au
  join monthly_sofs s on true
  join public.income_qb_uploads u
    on u.company = p_company
   and u.status = 'ready'
  join public.income_qb_transactions t
    on t.upload_id = u.id
   and coalesce(nullif(trim(t.sof_key), ''), nullif(trim(t.sof_base), ''), 'UNASSIGNED') = s.sof_key
   and nullif(trim(t.sof_base), '') is not distinct from s.sof_base
  where t.is_preferred
  group by
    coalesce(nullif(trim(t.sof_key), ''), nullif(trim(t.sof_base), ''), 'UNASSIGNED'),
    nullif(trim(t.sof_base), '')
),
memo_summary as (
  select
    m.sof_key,
    m.sof_base,
    (array_agg(
      m.memo order by m.transaction_date desc, m.id desc
    ) filter (where m.memo is not null))[1] as memo_description,
    max(m.transaction_date) filter (where m.memo is not null) as memo_date,
    count(*) filter (where m.memo is not null)::bigint as memo_entries
  from monthly_memos m
  group by m.sof_key, m.sof_base
)
select
  m.sof_key,
  m.sof_base,
  c.project_client,
  m.memo_description,
  m.memo_date,
  coalesce(m.memo_entries, 0)::bigint as memo_entries
from memo_summary m
left join project_clients c
  on c.sof_key = m.sof_key
 and c.sof_base is not distinct from m.sof_base
order by m.sof_base nulls last, m.sof_key;
$function$;

revoke all on function public.income_sof_metadata_month(date, text) from public, anon;
grant execute on function public.income_sof_metadata_month(date, text) to authenticated;

comment on function public.income_sof_metadata_month(date, text) is
  'Read-only monthly SOF memo/client metadata for authenticated users with active E-WORKS access; avoids per-row RLS overhead.';
