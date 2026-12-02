begin;

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120)
);

create table public.clinic_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  role text not null check (role in ('admin', 'clinician'))
);
create index on public.clinic_members (clinic_id, role);

create sequence public.clinic_backup_revision as integer;
revoke all on sequence public.clinic_backup_revision from public, anon, authenticated;

create table public.clinic_backups (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default nextval('public.clinic_backup_revision') check (revision > 0),
  updated_at timestamptz not null default now(),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 5000000),
  primary key (clinic_id, owner_id)
);

alter table public.clinics enable row level security;
alter table public.clinic_members enable row level security;
alter table public.clinic_backups enable row level security;
revoke all on public.clinics, public.clinic_members, public.clinic_backups from public, anon, authenticated;
grant select on public.clinics, public.clinic_members, public.clinic_backups to authenticated;

create policy membership_self on public.clinic_members for select to authenticated using (user_id = (select auth.uid()));
create policy clinic_member on public.clinics for select to authenticated using (
  exists (select 1 from public.clinic_members m where m.clinic_id = clinics.id and m.user_id = (select auth.uid()))
);
create policy backup_read on public.clinic_backups for select to authenticated using (
  exists (select 1 from public.clinic_members m where m.clinic_id = clinic_backups.clinic_id
    and m.user_id = (select auth.uid()) and (m.role = 'admin' or clinic_backups.owner_id = m.user_id))
);

create function public.save_clinic_backup(p_owner uuid, p_payload jsonb, p_expected_revision integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  requester uuid := auth.uid();
  clinic uuid;
  next_revision integer;
begin
  if requester is null or requester is distinct from p_owner then raise exception 'clinic_permission_denied' using errcode = '42501'; end if;
  select m.clinic_id into clinic from public.clinic_members m where m.user_id = requester for share;
  if clinic is null then raise exception 'clinic_membership_required' using errcode = '42501'; end if;
  if p_expected_revision is null or p_expected_revision < 0 or p_payload is null
     or jsonb_typeof(p_payload) <> 'object' or p_payload->>'version' is distinct from '1'
     or jsonb_typeof(p_payload->'data') is distinct from 'object' or octet_length(p_payload::text) > 5000000 then
    raise exception 'invalid_backup';
  end if;
  if p_expected_revision = 0 then
    insert into public.clinic_backups (clinic_id, owner_id, payload) values (clinic, requester, p_payload)
    on conflict (clinic_id, owner_id) do nothing returning revision into next_revision;
  else
    update public.clinic_backups set payload = p_payload, revision = nextval('public.clinic_backup_revision'), updated_at = now()
    where clinic_id = clinic and owner_id = requester and revision = p_expected_revision
    returning revision into next_revision;
  end if;
  if next_revision is null then raise exception 'backup_revision_conflict'; end if;
  return next_revision;
end;
$$;

create function public.delete_clinic_backup(p_owner uuid, p_revision integer)
returns void language plpgsql security definer set search_path = '' as $$
declare member public.clinic_members%rowtype;
begin
  select * into member from public.clinic_members where user_id = auth.uid() for share;
  if member.clinic_id is null or p_owner is null or (member.role <> 'admin' and member.user_id <> p_owner) then
    raise exception 'clinic_permission_denied' using errcode = '42501';
  end if;
  delete from public.clinic_backups where clinic_id = member.clinic_id and owner_id = p_owner and revision = p_revision;
  if not found then raise exception 'backup_revision_conflict'; end if;
end;
$$;

create function public.list_clinic_members()
returns table (id uuid, email text, role text)
language sql stable security definer set search_path = '' as $$
  select member.user_id, users.email::text, member.role
  from public.clinic_members requester
  join public.clinic_members member on member.clinic_id = requester.clinic_id
  join auth.users users on users.id = member.user_id
  where requester.user_id = auth.uid() and requester.role = 'admin'
  order by member.role, users.email;
$$;

create function public.add_clinic_clinician(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  clinic uuid;
  target uuid;
begin
  select clinic_id into clinic from public.clinic_members where user_id = auth.uid() and role = 'admin' for share;
  if clinic is null then raise exception 'clinic_permission_denied' using errcode = '42501'; end if;
  select id into target from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if target is null then raise exception 'confirmed_account_required'; end if;
  insert into public.clinic_members (user_id, clinic_id, role) values (target, clinic, 'clinician')
  on conflict (user_id) do nothing;
  if not found then raise exception 'account_already_in_clinic'; end if;
end;
$$;

revoke all on function public.save_clinic_backup(uuid, jsonb, integer), public.delete_clinic_backup(uuid, integer),
  public.list_clinic_members(), public.add_clinic_clinician(text) from public, anon, authenticated;
grant execute on function public.save_clinic_backup(uuid, jsonb, integer), public.delete_clinic_backup(uuid, integer),
  public.list_clinic_members(), public.add_clinic_clinician(text) to authenticated;

commit;
