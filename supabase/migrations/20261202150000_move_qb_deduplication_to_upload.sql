-- Keep duplicate precedence at ingest time so dashboard reads never hash and
-- sort the entire QB history on every request.
alter table public.income_qb_transactions
  add column if not exists row_signature text,
  add column if not exists duplicate_occurrence integer not null default 1,
  add column if not exists is_preferred boolean not null default true;

update public.income_qb_transactions t
set row_signature = md5(jsonb_build_array(
  t.division, t.project_group, t.sof_label, t.sof_key, t.sof_base,
  t.type, t.transaction_date, t.num, t.name, t.memo, t.account,
  t.debit, t.credit, t.balance
)::text)
where t.row_signature is null;

with occurrence_rows as (
  select t.id,
    row_number() over (
      partition by t.upload_id, t.row_signature
      order by t.source_row, t.id
    )::integer as occurrence
  from public.income_qb_transactions t
)
update public.income_qb_transactions t
set duplicate_occurrence = o.occurrence
from occurrence_rows o
where t.id = o.id
  and t.duplicate_occurrence is distinct from o.occurrence;

with preferred_rows as (
  select t.id,
    row_number() over (
      partition by t.row_signature, t.duplicate_occurrence
      order by u.created_at desc, u.id desc
    ) = 1 as is_preferred
  from public.income_qb_transactions t
  join public.income_qb_uploads u on u.id = t.upload_id
  where u.status = 'ready'
)
update public.income_qb_transactions t
set is_preferred = p.is_preferred
from preferred_rows p
where t.id = p.id
  and t.is_preferred is distinct from p.is_preferred;

alter table public.income_qb_transactions
  alter column row_signature set not null;

create index if not exists income_qb_tx_upload_signature_occurrence_idx
  on public.income_qb_transactions(upload_id, row_signature, duplicate_occurrence);
create index if not exists income_qb_tx_signature_occurrence_idx
  on public.income_qb_transactions(row_signature, duplicate_occurrence);

create or replace function public.income_insert_qb_transaction_batch(p_upload_id uuid, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_status text;
  v_inserted integer := 0;
  v_requested integer;
  v_last_source_row integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.income_app_access a
    where a.user_id = auth.uid() and a.is_active
  ) then
    raise exception 'Active E-WORKS access is required.';
  end if;
  if p_upload_id is null or jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'A valid upload id and transaction array are required.';
  end if;
  v_requested := jsonb_array_length(p_rows);
  if v_requested < 1 or v_requested > 500 then
    raise exception 'Each upload batch must contain between 1 and 500 rows.';
  end if;

  select u.status into v_status
  from public.income_qb_uploads u
  where u.id = p_upload_id
  for update;
  if not found or v_status <> 'processing' then
    raise exception 'The upload is missing or is no longer accepting transaction rows.';
  end if;
  select coalesce(max(t.source_row), 0) into v_last_source_row
  from public.income_qb_transactions t
  where t.upload_id = p_upload_id;
  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as x(source_row integer, category text)
    where coalesce(x.source_row, 0) < 1
       or coalesce(x.category, 'Other') not in ('Revenue','Materials','Labor','Overhead','Other')
  ) then
    raise exception 'The transaction batch contains an invalid source row or category.';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_rows) as x(source_row integer)
    where x.source_row <= v_last_source_row
  ) then
    raise exception 'Transaction batches must be sent in source row order.';
  end if;

  with incoming as (
    select p_upload_id as upload_id, x.*,
      md5(jsonb_build_array(
        x.division, x.project_group, x.sof_label, x.sof_key, x.sof_base,
        x.type, x.transaction_date, x.num, x.name, x.memo, x.account,
        coalesce(x.debit, 0)::numeric(18,2),
        coalesce(x.credit, 0)::numeric(18,2),
        x.balance::numeric(18,2)
      )::text) as row_signature
    from jsonb_to_recordset(p_rows) as x(
      source_row integer, division text, project_group text, sof_label text,
      sof_key text, sof_base text, type text, transaction_date date,
      num text, name text, memo text, account text, debit numeric,
      credit numeric, balance numeric, category text
    )
  ), sequenced as (
    select i.*,
      coalesce((
        select max(t.duplicate_occurrence)
        from public.income_qb_transactions t
        where t.upload_id = p_upload_id and t.row_signature = i.row_signature
      ), 0) + row_number() over (
        partition by i.row_signature order by i.source_row
      )::integer as duplicate_occurrence
    from incoming i
  )
  insert into public.income_qb_transactions (
    upload_id, source_row, division, project_group, sof_label, sof_key, sof_base,
    type, transaction_date, num, name, memo, account, debit, credit, balance,
    category, row_signature, duplicate_occurrence
  )
  select upload_id, source_row, division, project_group, sof_label, sof_key, sof_base,
    type, transaction_date, num, name, memo, account, coalesce(debit, 0),
    coalesce(credit, 0), balance, coalesce(category, 'Other'), row_signature,
    duplicate_occurrence
  from sequenced;

  get diagnostics v_inserted = row_count;
  if v_inserted <> v_requested then
    raise exception 'Only % of % transaction rows were inserted.', v_inserted, v_requested;
  end if;
  return v_inserted;
end;
$function$;

create or replace function public.income_finalize_qb_upload(
  p_upload_id uuid,
  p_transaction_count integer,
  p_error_message text default null
) returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_company text;
  v_report_date date;
begin
  if auth.uid() is null or not exists (
    select 1 from public.income_app_access a
    where a.user_id = auth.uid() and a.is_active
  ) then
    raise exception 'Active E-WORKS access is required.';
  end if;

  select company, report_date into v_company, v_report_date
  from public.income_qb_uploads
  where id = p_upload_id
  for update;
  if not found then raise exception 'Upload not found'; end if;

  update public.income_qb_uploads
  set status = case when p_error_message is null then 'ready' else 'failed' end,
      transaction_count = greatest(coalesce(p_transaction_count, 0), 0),
      error_message = case when p_error_message is null then null else left(p_error_message, 1000) end,
      updated_at = now()
  where id = p_upload_id;

  if p_error_message is null then
    -- Serialize canonical-row changes for this company while overlapping QB
    -- reports are reconciled.
    perform pg_advisory_xact_lock(hashtext(v_company), 0);

    with impacted as materialized (
      select distinct row_signature, duplicate_occurrence
      from public.income_qb_transactions
      where upload_id = p_upload_id
    ), ranked as (
      select t.id,
        row_number() over (
          partition by t.row_signature, t.duplicate_occurrence
          order by u.created_at desc, u.id desc
        ) = 1 as is_preferred
      from impacted i
      join public.income_qb_transactions t
        on t.row_signature = i.row_signature
       and t.duplicate_occurrence = i.duplicate_occurrence
      join public.income_qb_uploads u on u.id = t.upload_id
      where u.status = 'ready'
    )
    update public.income_qb_transactions t
    set is_preferred = r.is_preferred
    from ranked r
    where t.id = r.id
      and t.is_preferred is distinct from r.is_preferred;

    delete from public.income_qb_uploads
    where company = v_company and report_date = v_report_date
      and id <> p_upload_id and status = 'ready';
  end if;
end;
$function$;

create or replace view public.income_transactions_ready
with (security_invoker = true) as
select t.id, t.upload_id, t.source_row, t.division, t.project_group,
  t.sof_label, t.sof_key, t.sof_base, t.type, t.transaction_date,
  t.num, t.name, t.memo, t.account, t.debit, t.credit, t.balance,
  t.category, t.created_at, u.sheet_name, u.report_date, u.file_name
from public.income_qb_transactions t
join public.income_qb_uploads u on u.id = t.upload_id
where u.status = 'ready' and t.is_preferred;

revoke all on table public.income_transactions_ready from anon;
grant select on table public.income_transactions_ready to authenticated;
revoke all on function public.income_insert_qb_transaction_batch(uuid, jsonb) from public, anon;
revoke all on function public.income_finalize_qb_upload(uuid, integer, text) from public, anon;
grant execute on function public.income_insert_qb_transaction_batch(uuid, jsonb) to authenticated;
grant execute on function public.income_finalize_qb_upload(uuid, integer, text) to authenticated;

notify pgrst, 'reload schema';
