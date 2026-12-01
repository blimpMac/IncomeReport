drop index if exists public.income_qb_uploads_company_sheet_name_key;

create or replace function public.income_begin_qb_upload(
  p_file_name text,
  p_file_type text,
  p_sheet_name text,
  p_report_date date,
  p_min_date date default null,
  p_max_date date default null,
  p_company text default 'Greenlight Power Inc.'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_upload_id uuid;
  v_company text := coalesce(nullif(btrim(p_company),''),'Greenlight Power Inc.');
begin
  if auth.uid() is null or not exists (
    select 1 from public.income_app_access a where a.user_id=auth.uid() and a.is_active
  ) then raise exception 'Active E-WORKS access is required.'; end if;
  if lower(coalesce(p_file_type,'')) not in ('csv','xlsx','xls') then raise exception 'Unsupported file type'; end if;
  if coalesce(trim(p_sheet_name),'') !~ '^QB [0-9]{1,2}/[0-9]{1,2}/[0-9]{4}$' then raise exception 'Invalid QB worksheet name'; end if;
  if p_report_date is null then raise exception 'Report date is required'; end if;
  if v_company not in ('Greenlight Power Inc.','Gemcor (Greenmetal Electric)') then raise exception 'Choose a valid company for this QuickBooks upload'; end if;

  perform pg_advisory_xact_lock(hashtext(v_company), p_report_date - date '2000-01-01');
  insert into public.income_qb_uploads(
    file_name,file_type,sheet_name,report_date,detected_min_date,detected_max_date,
    status,transaction_count,uploaded_by,company
  ) values (
    left(coalesce(p_file_name,'QB upload'),500),lower(p_file_type),p_sheet_name,p_report_date,
    p_min_date,p_max_date,'processing',0,auth.uid(),v_company
  ) returning id into v_upload_id;
  return v_upload_id;
end;
$$;

create or replace function public.income_finalize_qb_upload(
  p_upload_id uuid,
  p_transaction_count integer,
  p_error_message text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company text;
  v_report_date date;
begin
  if auth.uid() is null or not exists (
    select 1 from public.income_app_access a where a.user_id=auth.uid() and a.is_active
  ) then raise exception 'Active E-WORKS access is required.'; end if;

  select company, report_date into v_company, v_report_date
  from public.income_qb_uploads where id=p_upload_id for update;
  if not found then raise exception 'Upload not found'; end if;

  update public.income_qb_uploads
  set status=case when p_error_message is null then 'ready' else 'failed' end,
      transaction_count=greatest(coalesce(p_transaction_count,0),0),
      error_message=case when p_error_message is null then null else left(p_error_message,1000) end,
      updated_at=now()
  where id=p_upload_id;

  if p_error_message is null then
    delete from public.income_qb_uploads
    where company=v_company and report_date=v_report_date
      and id<>p_upload_id and status='ready';
  end if;
end;
$$;

revoke all on function public.income_begin_qb_upload(text,text,text,date,date,date,text) from public, anon;
revoke all on function public.income_finalize_qb_upload(uuid,integer,text) from public, anon;
grant execute on function public.income_begin_qb_upload(text,text,text,date,date,date,text) to authenticated;
grant execute on function public.income_finalize_qb_upload(uuid,integer,text) to authenticated;
notify pgrst, 'reload schema';