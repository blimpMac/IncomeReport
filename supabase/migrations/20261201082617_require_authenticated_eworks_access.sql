-- Require an active E-WORKS Auth account for all financial data and RPCs.
-- This allowlist means ordinary Supabase signups do not grant E-WORKS access.

create table if not exists public.income_app_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'finance' check (role in ('finance','admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.income_app_access enable row level security;
revoke all on table public.income_app_access from public, anon, authenticated;
grant select on table public.income_app_access to authenticated;
drop policy if exists income_app_access_self_read on public.income_app_access;
create policy income_app_access_self_read
on public.income_app_access for select
to authenticated
using (user_id = (select auth.uid()) and is_active = true);

do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname like 'income_%'
      and c.relkind in ('r','v','m','p','f')
  loop
    execute format('revoke all on table public.%I from public, anon', r.relname);
  end loop;
end $$;

grant select, insert, update, delete on table public.income_reference_projects to authenticated;
grant select, insert, update, delete on table public.income_qb_uploads to authenticated;
grant select, insert, update, delete on table public.income_qb_transactions to authenticated;
grant select on table public.income_all_transactions, public.income_sof_summary,
  public.income_transactions_ready to authenticated;

alter view public.income_all_transactions set (security_invoker = true);
alter view public.income_sof_summary set (security_invoker = true);
alter view public.income_transactions_ready set (security_invoker = true);

drop policy if exists income_reference_public_read on public.income_reference_projects;
drop policy if exists income_uploads_public_read on public.income_qb_uploads;
drop policy if exists income_transactions_public_read on public.income_qb_transactions;
drop policy if exists income_reference_authenticated_read on public.income_reference_projects;
drop policy if exists income_uploads_authenticated_all on public.income_qb_uploads;
drop policy if exists income_transactions_authenticated_all on public.income_qb_transactions;

create policy income_reference_active_finance_access
on public.income_reference_projects for all to authenticated
using (exists (select 1 from public.income_app_access a where a.user_id=(select auth.uid()) and a.is_active))
with check (exists (select 1 from public.income_app_access a where a.user_id=(select auth.uid()) and a.is_active));
create policy income_uploads_active_finance_access
on public.income_qb_uploads for all to authenticated
using (exists (select 1 from public.income_app_access a where a.user_id=(select auth.uid()) and a.is_active))
with check (exists (select 1 from public.income_app_access a where a.user_id=(select auth.uid()) and a.is_active));
create policy income_transactions_active_finance_access
on public.income_qb_transactions for all to authenticated
using (exists (select 1 from public.income_app_access a where a.user_id=(select auth.uid()) and a.is_active))
with check (exists (select 1 from public.income_app_access a where a.user_id=(select auth.uid()) and a.is_active));

-- Security-definer functions enforce the access allowlist in the function body.
create or replace function public.income_begin_qb_upload(
  p_file_name text,p_file_type text,p_sheet_name text,p_report_date date,
  p_min_date date default null,p_max_date date default null,
  p_company text default 'Greenlight Power Inc.'
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_upload_id uuid; v_company text:=coalesce(nullif(btrim(p_company),''),'Greenlight Power Inc.');
begin
  if auth.uid() is null or not exists(select 1 from public.income_app_access a where a.user_id=auth.uid() and a.is_active) then
    raise exception 'Active E-WORKS access is required.';
  end if;
  if lower(coalesce(p_file_type,'')) not in ('csv','xlsx','xls') then raise exception 'Unsupported file type'; end if;
  if coalesce(trim(p_sheet_name),'') !~ '^QB [0-9]{1,2}/[0-9]{1,2}/[0-9]{4}$' then raise exception 'Invalid QB worksheet name'; end if;
  if p_report_date is null then raise exception 'Report date is required'; end if;
  if v_company not in ('Greenlight Power Inc.','Gemcor (Greenmetal Electric)') then raise exception 'Choose a valid company for this QuickBooks upload'; end if;
  select id into v_upload_id from public.income_qb_uploads where company=v_company and sheet_name=p_sheet_name for update;
  if v_upload_id is null then
    insert into public.income_qb_uploads(file_name,file_type,sheet_name,report_date,detected_min_date,detected_max_date,status,transaction_count,uploaded_by,company)
    values(left(coalesce(p_file_name,'QB upload'),500),lower(p_file_type),p_sheet_name,p_report_date,p_min_date,p_max_date,'processing',0,auth.uid(),v_company)
    returning id into v_upload_id;
  else
    delete from public.income_qb_transactions where upload_id=v_upload_id;
    update public.income_qb_uploads set file_name=left(coalesce(p_file_name,'QB upload'),500),file_type=lower(p_file_type),
      report_date=p_report_date,detected_min_date=p_min_date,detected_max_date=p_max_date,status='processing',
      error_message=null,transaction_count=0,uploaded_by=auth.uid(),updated_at=now() where id=v_upload_id;
  end if;
  return v_upload_id;
end; $$;

create or replace function public.income_finalize_qb_upload(p_upload_id uuid,p_transaction_count integer,p_error_message text default null)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or not exists(select 1 from public.income_app_access a where a.user_id=auth.uid() and a.is_active) then
    raise exception 'Active E-WORKS access is required.';
  end if;
  if not exists(select 1 from public.income_qb_uploads where id=p_upload_id) then raise exception 'Upload not found'; end if;
  update public.income_qb_uploads set status=case when p_error_message is null then 'ready' else 'failed' end,
    transaction_count=greatest(coalesce(p_transaction_count,0),0),
    error_message=case when p_error_message is null then null else left(p_error_message,1000) end,
    updated_at=now() where id=p_upload_id;
end; $$;

create or replace function public.income_insert_qb_transaction_batch(p_upload_id uuid,p_rows jsonb)
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_status text; v_inserted integer:=0; v_requested integer;
begin
  if auth.uid() is null or not exists(select 1 from public.income_app_access a where a.user_id=auth.uid() and a.is_active) then
    raise exception 'Active E-WORKS access is required.';
  end if;
  if p_upload_id is null or jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'A valid upload id and transaction array are required.'; end if;
  v_requested:=jsonb_array_length(p_rows);
  if v_requested<1 or v_requested>500 then raise exception 'Each upload batch must contain between 1 and 500 rows.'; end if;
  select status into v_status from public.income_qb_uploads where id=p_upload_id for update;
  if not found or v_status<>'processing' then raise exception 'The upload is missing or is no longer accepting transaction rows.'; end if;
  if exists(select 1 from jsonb_to_recordset(p_rows) as x(source_row integer,category text)
    where coalesce(x.source_row,0)<1 or coalesce(x.category,'Other') not in ('Revenue','Materials','Labor','Overhead','Other')) then
    raise exception 'The transaction batch contains an invalid source row or category.';
  end if;
  insert into public.income_qb_transactions(upload_id,source_row,division,project_group,sof_label,sof_key,sof_base,type,transaction_date,num,name,memo,account,debit,credit,balance,category)
  select p_upload_id,x.source_row,x.division,x.project_group,x.sof_label,x.sof_key,x.sof_base,x.type,x.transaction_date,x.num,x.name,x.memo,x.account,
    coalesce(x.debit,0),coalesce(x.credit,0),x.balance,coalesce(x.category,'Other')
  from jsonb_to_recordset(p_rows) as x(source_row integer,division text,project_group text,sof_label text,sof_key text,sof_base text,
    type text,transaction_date date,num text,name text,memo text,account text,debit numeric,credit numeric,balance numeric,category text);
  get diagnostics v_inserted=row_count;
  if v_inserted<>v_requested then raise exception 'Only % of % transaction rows were inserted.',v_inserted,v_requested; end if;
  return v_inserted;
end; $$;

create or replace function public.income_replace_reference_projects(
  p_rows jsonb,p_file_name text,p_source_file_id text,p_source_modified_at timestamptz,p_confirmation text
) returns integer language plpgsql security definer set search_path='' as $$
declare v_count integer;
begin
  if auth.uid() is null or not exists(select 1 from public.income_app_access a where a.user_id=auth.uid() and a.is_active) then
    raise exception 'Active E-WORKS access is required.';
  end if;
  if p_confirmation is distinct from 'REPLACE_REFERENCE_DATA' then raise exception 'Reference sync confirmation is invalid.'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Reference sync payload must be a JSON array.'; end if;
  v_count:=jsonb_array_length(p_rows);
  if v_count<1 or v_count>5000 then raise exception 'Reference sync row count % is outside the allowed range.',v_count; end if;
  if exists(select 1 from jsonb_array_elements(p_rows) r where coalesce((r->>'source_row')::integer,0)<1
    or coalesce(r->>'source_sheet','')<>'REFERENCE DATA' or jsonb_typeof(r->'source_cells') is distinct from 'array') then
    raise exception 'Reference sync payload contains an invalid source row.';
  end if;
  insert into public.income_source_imports(source_type,source_file_id,source_file_name,source_modified_at,excluded_sheets,imported_sheets,
    source_nonempty_rows,reference_rows,qb_transactions,status,notes,completed_at)
  values('excel_upload',coalesce(nullif(p_source_file_id,''),gen_random_uuid()::text),coalesce(nullif(p_file_name,''),'Uploaded workbook'),
    p_source_modified_at,array['FORMAT']::text[],array['REFERENCE DATA']::text[],v_count,v_count,0,'ready',
    'Reference Data replaced from a user-selected Excel workbook. Google Drive was not accessed or modified.',now());
  delete from public.income_reference_projects where id is not null;
  insert into public.income_reference_projects(source_row,project_name,sof_number,sof_key,sof_base,po_contract,project_location,client_name,
    project_owner,construction_classification,scope_of_works,pic,contact_no,date_of_award,start_date,target_completion_date,contract_value,
    planned_pct,actual_pct,remarks,project_status,actual_completion_date,final_contract_value,certificate_of_completion,project_code,
    cancelled_date,materials_budget,labor_budget,overhead_budget,tpc_budget,total_cost_budget,source_updated_at,source_sheet,source_cells,
    source_file_id,source_modified_at)
  select x.source_row,nullif(x.project_name,''),nullif(x.sof_number,''),nullif(x.sof_key,''),nullif(x.sof_base,''),nullif(x.po_contract,''),
    nullif(x.project_location,''),nullif(x.client_name,''),nullif(x.project_owner,''),nullif(x.construction_classification,''),
    nullif(x.scope_of_works,''),nullif(x.pic,''),nullif(x.contact_no,''),x.date_of_award,x.start_date,x.target_completion_date,
    coalesce(x.contract_value,0),coalesce(x.planned_pct,0),coalesce(x.actual_pct,0),nullif(x.remarks,''),nullif(x.project_status,''),
    x.actual_completion_date,coalesce(x.final_contract_value,0),nullif(x.certificate_of_completion,''),nullif(x.project_code,''),
    x.cancelled_date,coalesce(x.materials_budget,0),coalesce(x.labor_budget,0),coalesce(x.overhead_budget,0),coalesce(x.tpc_budget,0),
    coalesce(x.total_cost_budget,0),now(),'REFERENCE DATA',x.source_cells,coalesce(nullif(p_source_file_id,''),p_file_name),p_source_modified_at
  from jsonb_to_recordset(p_rows) as x(source_row integer,project_name text,sof_number text,sof_key text,sof_base text,po_contract text,
    project_location text,client_name text,project_owner text,construction_classification text,scope_of_works text,pic text,contact_no text,
    date_of_award date,start_date date,target_completion_date date,contract_value numeric,planned_pct numeric,actual_pct numeric,remarks text,
    project_status text,actual_completion_date date,final_contract_value numeric,certificate_of_completion text,project_code text,
    cancelled_date date,materials_budget numeric,labor_budget numeric,overhead_budget numeric,tpc_budget numeric,total_cost_budget numeric,
    source_sheet text,source_cells jsonb);
  return v_count;
end; $$;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'income_%' and p.prokind='f'
  loop
    execute format('revoke execute on function %s from public, anon',r.signature);
    execute format('grant execute on function %s to authenticated',r.signature);
  end loop;
end $$;

revoke all on sequence public.income_reference_projects_id_seq,public.income_qb_transactions_id_seq from public,anon;
grant usage,select on sequence public.income_reference_projects_id_seq,public.income_qb_transactions_id_seq to authenticated;
