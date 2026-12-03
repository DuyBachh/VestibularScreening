begin;

create schema if not exists recovery_internal;
revoke all on schema recovery_internal from public, anon, authenticated;

create table if not exists recovery_internal.lookup_limits (
  caller_key text primary key,
  window_id bigint not null,
  attempts integer not null check (attempts between 1 and 12)
);
alter table recovery_internal.lookup_limits enable row level security;
revoke all on recovery_internal.lookup_limits from public, anon, authenticated;
create index if not exists recovery_lookup_window_idx on recovery_internal.lookup_limits (window_id);

create or replace function public.check_recovery_account(account_email text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  address text := lower(btrim(account_email));
  headers jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  -- The Supabase gateway sets this header. Unidentified callers share one bucket.
  caller text := coalesce(nullif(headers->>'cf-connecting-ip', ''), 'unknown');
  lookup_key text := md5(left(caller, 64));
  current_window bigint := floor(extract(epoch from clock_timestamp()) / 600)::bigint;
begin
  if address is null or length(address) > 254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception using errcode = '22023', message = 'Invalid email address';
  end if;

  delete from recovery_internal.lookup_limits
  where lookup_limits.caller_key in (
    select stale.caller_key from recovery_internal.lookup_limits as stale
    where stale.window_id < current_window - 144
    order by stale.window_id
    limit 100 for update skip locked
  );
  insert into recovery_internal.lookup_limits as limits (caller_key, window_id, attempts)
  values (lookup_key, current_window, 1)
  on conflict on constraint lookup_limits_pkey do update
    set window_id = excluded.window_id,
        attempts = case when limits.window_id = excluded.window_id then limits.attempts + 1 else 1 end
    where limits.window_id <> excluded.window_id or limits.attempts < 12;
  if not found then
    raise exception using errcode = 'PT429', message = 'Too many account checks';
  end if;

  return exists (
    select 1 from auth.users as u
    where u.email = address and u.deleted_at is null and not u.is_sso_user
  );
end;
$$;

revoke all on function public.check_recovery_account(text) from public, anon, authenticated;
grant execute on function public.check_recovery_account(text) to anon, authenticated;

commit;
