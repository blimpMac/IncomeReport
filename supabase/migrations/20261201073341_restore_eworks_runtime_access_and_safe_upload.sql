-- Runtime compatibility for the login-free E-WORKS client.
-- Read access remains limited to E-WORKS data; raw import archives stay private.
drop policy if exists income_transactions_public_read on public.income_qb_transactions;
create policy income_transactions_public_read
  on public.income_qb_transactions for select to anon using (true);
grant select on public.income_qb_transactions to anon;

drop policy if exists income_reference_public_read on public.income_reference_projects;
create policy income_reference_public_read
  on public.income_reference_projects for select to anon using (true);
grant select on public.income_reference_projects to anon;

grant select on public.income_qb_uploads to anon;
grant select on public.income_transactions_ready to anon;
grant select on public.income_sof_summary to anon;
grant select on public.income_all_transactions to anon;

grant execute on function public.income_monthly_report(date) to anon;
grant execute on function public.income_monthly_sof_summary(date) to anon;
grant execute on function public.income_dashboard_filtered(date,text) to anon;
grant execute on function public.income_replace_reference_projects(jsonb,text,text,timestamptz,text) to anon;
grant execute on function public.income_begin_qb_upload(text,text,text,date,date,date,text) to anon;
grant execute on function public.income_finalize_qb_upload(uuid,integer,text) to anon;
grant execute on function public.income_financial_monitor_month(date,text,text) to anon;
grant execute on function public.income_project_analysis_summary_v2(date,date,text,text) to anon;
grant execute on function public.income_project_transaction_page_v2(date,date,text,text,text,integer,integer) to anon;
grant execute on function public.income_budget_projects(text) to anon;
grant execute on function public.income_cost_account_breakdown(text) to anon;
grant execute on function public.income_monthly_project_summary(date) to anon;

create or replace function public.income_insert_qb_transaction_batch(
  p_upload_id uuid,
  p_rows jsonb
) returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_status text;
  v_inserted integer := 0;
  v_requested integer;
begin
  if p_upload_id is null or jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'A valid upload id and transaction array are required.';
  end if;

  v_requested := jsonb_array_length(p_rows);
  if v_requested < 1 or v_requested > 500 then
    raise exception 'Each upload batch must contain between 1 and 500 rows.';
  end if;

  select status into v_status
  from public.income_qb_uploads
  where id = p_upload_id
  for update;

  if not found or v_status <> 'processing' then
    raise exception 'The upload is missing or is no longer accepting transaction rows.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as x(source_row integer, category text)
    where coalesce(x.source_row, 0) < 1
       or coalesce(x.category, 'Other') not in ('Revenue','Materials','Labor','Overhead','Other')
  ) then
    raise exception 'The transaction batch contains an invalid source row or category.';
  end if;

  insert into public.income_qb_transactions (
    upload_id, source_row, division, project_group, sof_label, sof_key, sof_base,
    type, transaction_date, num, name, memo, account, debit, credit, balance, category
  )
  select
    p_upload_id, x.source_row, x.division, x.project_group, x.sof_label, x.sof_key, x.sof_base,
    x.type, x.transaction_date, x.num, x.name, x.memo, x.account,
    coalesce(x.debit, 0), coalesce(x.credit, 0), x.balance, coalesce(x.category, 'Other')
  from jsonb_to_recordset(p_rows) as x(
    source_row integer, division text, project_group text, sof_label text,
    sof_key text, sof_base text, type text, transaction_date date, num text,
    name text, memo text, account text, debit numeric, credit numeric,
    balance numeric, category text
  );

  get diagnostics v_inserted = row_count;
  if v_inserted <> v_requested then
    raise exception 'Only % of % transaction rows were inserted.', v_inserted, v_requested;
  end if;
  return v_inserted;
end;
$function$;

revoke all on function public.income_insert_qb_transaction_batch(uuid,jsonb) from public;
grant execute on function public.income_insert_qb_transaction_batch(uuid,jsonb) to anon, authenticated;

notify pgrst, 'reload schema';
