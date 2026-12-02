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
    )
    and not exists (
      select 1 from public.income_app_access a
      where lower(a.username) = lower(btrim(p_username))
    );
$function$;

revoke all on function public.income_username_available(text) from public;
grant execute on function public.income_username_available(text) to anon, authenticated;
