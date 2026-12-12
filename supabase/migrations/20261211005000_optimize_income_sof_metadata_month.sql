-- Speed up monthly SOF metadata lookups without changing the RPC contract.
-- Scope historical client aggregation to SOFs present in the requested month,
-- and read the base transaction/upload tables directly (avoids the nested
-- income_all_transactions -> income_transactions_ready view joins).

create index if not exists income_qb_tx_upload_date_preferred_idx
  on public.income_qb_transactions (upload_id, transaction_date)
  include (sof_key, sof_base, memo)
  where is_preferred;

create index if not exists income_qb_tx_upload_sof_preferred_idx
  on public.income_qb_transactions (
    upload_id,
    (coalesce(nullif(trim(sof_key), ''), nullif(trim(sof_base), ''), 'UNASSIGNED')),
    (nullif(trim(sof_base), ''))
  )
  include (project_group)
  where is_preferred;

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
  from public.income_qb_transactions t
  join public.income_qb_uploads u on u.id = t.upload_id
  cross join bounds b
  where u.company = p_company
    and u.status = 'ready'
    and t.is_preferred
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
  from monthly_sofs s
  join public.income_qb_transactions t
    on coalesce(nullif(trim(t.sof_key), ''), nullif(trim(t.sof_base), ''), 'UNASSIGNED') = s.sof_key
   and nullif(trim(t.sof_base), '') is not distinct from s.sof_base
  join public.income_qb_uploads u on u.id = t.upload_id
  where u.company = p_company
    and u.status = 'ready'
    and t.is_preferred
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
  'Returns monthly memo metadata and historical client names only for SOFs present in the selected month; optimized to use targeted transaction indexes.';
