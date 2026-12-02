alter table public.income_user_requests
  add column if not exists username text;

alter table public.income_app_access
  add column if not exists username text;

create unique index if not exists income_user_requests_username_lower_uidx
  on public.income_user_requests (lower(username))
  where nullif(btrim(username), '') is not null;

create or replace function public.income_create_user_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
begin
  insert into public.income_user_requests(user_id,email,full_name,username,status)
  values (
    new.id,
    coalesce(new.email,''),
    coalesce(new.raw_user_meta_data->>'full_name',''),
    nullif(btrim(new.raw_user_meta_data->>'username'),''),
    'pending'
  )
  on conflict(user_id) do update
  set email=excluded.email,
      full_name=excluded.full_name,
      username=excluded.username,
      updated_at=now();
  return new;
end;
$function$;

create or replace function public.income_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(nullif(btrim(p_username), '') ~ '^[A-Za-z0-9._-]{3,32}$', false)
    and not exists (
      select 1 from public.income_user_requests r
      where lower(r.username) = lower(btrim(p_username))
    );
$function$;

revoke all on function public.income_username_available(text) from public;
grant execute on function public.income_username_available(text) to anon, authenticated;
