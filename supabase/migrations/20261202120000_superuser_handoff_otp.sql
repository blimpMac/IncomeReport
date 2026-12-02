-- Transfer E-WORKS superuser ownership only after email OTP reauthentication.
create table if not exists public.income_superuser_handoffs (
  id uuid primary key default gen_random_uuid(),
  initiator_user_id uuid not null references auth.users(id) on delete cascade,
  target_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  completed_at timestamptz,
  canceled_at timestamptz,
  constraint income_superuser_handoff_distinct_users check (initiator_user_id <> target_user_id)
);

create index if not exists income_superuser_handoffs_initiator_created_idx
  on public.income_superuser_handoffs (initiator_user_id, created_at desc);

alter table public.income_superuser_handoffs enable row level security;
revoke all on table public.income_superuser_handoffs from public, anon, authenticated;

create or replace function public.income_begin_superuser_handoff(p_target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_target_role text;
  v_target_active boolean;
  v_handoff_id uuid;
begin
  if v_user_id is null or not exists (
    select 1 from public.income_app_access a
    where a.user_id = v_user_id and a.is_active and a.role = 'superuser'
  ) then
    raise exception 'Active superuser access is required.';
  end if;

  select a.role, a.is_active into v_target_role, v_target_active
  from public.income_app_access a where a.user_id = p_target_user_id;
  if not found or not v_target_active or v_target_role = 'superuser' then
    raise exception 'Choose a different active E-WORKS account to receive superuser access.';
  end if;

  update public.income_superuser_handoffs
  set canceled_at = now()
  where initiator_user_id = v_user_id
    and completed_at is null and canceled_at is null;

  insert into public.income_superuser_handoffs(initiator_user_id, target_user_id)
  values (v_user_id, p_target_user_id)
  returning id into v_handoff_id;

  return v_handoff_id;
end;
$function$;

create or replace function public.income_cancel_superuser_handoff(p_handoff_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update public.income_superuser_handoffs
  set canceled_at = now()
  where id = p_handoff_id
    and initiator_user_id = auth.uid()
    and completed_at is null and canceled_at is null;
end;
$function$;

create or replace function public.income_complete_superuser_handoff(p_handoff_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_target_user_id uuid;
  v_created_at timestamptz;
  v_expires_at timestamptz;
  v_completed_at timestamptz;
  v_canceled_at timestamptz;
  v_otp_timestamp bigint;
begin
  if v_user_id is null or not exists (
    select 1 from public.income_app_access a
    where a.user_id = v_user_id and a.is_active and a.role = 'superuser'
  ) then
    raise exception 'Active superuser access is required.';
  end if;

  select h.target_user_id, h.created_at, h.expires_at, h.completed_at, h.canceled_at
  into v_target_user_id, v_created_at, v_expires_at, v_completed_at, v_canceled_at
  from public.income_superuser_handoffs h
  where h.id = p_handoff_id and h.initiator_user_id = v_user_id
  for update;
  if not found or v_completed_at is not null or v_canceled_at is not null or v_expires_at <= now() then
    raise exception 'This handoff has expired or is no longer available. Start again.';
  end if;

  select max((m->>'timestamp')::bigint) into v_otp_timestamp
  from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) as methods(m)
  where m->>'method' = 'otp';
  if coalesce(v_otp_timestamp, 0) < floor(extract(epoch from v_created_at))::bigint then
    raise exception 'Verify the email OTP sent for this handoff before completing it.';
  end if;

  if not exists (
    select 1 from public.income_app_access a
    where a.user_id = v_target_user_id and a.is_active and a.role <> 'superuser'
  ) then
    raise exception 'The receiving account is no longer eligible for this handoff.';
  end if;

  update public.income_app_access set role = 'superuser', updated_at = now()
  where user_id = v_target_user_id;
  update public.income_app_access set role = 'finance', updated_at = now()
  where user_id = v_user_id;
  update public.income_superuser_handoffs set completed_at = now() where id = p_handoff_id;
end;
$function$;

revoke all on function public.income_begin_superuser_handoff(uuid) from public, anon;
revoke all on function public.income_cancel_superuser_handoff(uuid) from public, anon;
revoke all on function public.income_complete_superuser_handoff(uuid) from public, anon;
grant execute on function public.income_begin_superuser_handoff(uuid) to authenticated;
grant execute on function public.income_cancel_superuser_handoff(uuid) to authenticated;
grant execute on function public.income_complete_superuser_handoff(uuid) to authenticated;
