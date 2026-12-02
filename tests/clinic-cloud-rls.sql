-- Run against a test database with Supabase auth.users/auth.uid fixtures and the clinic migration.
begin;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'admin@example.invalid', now()),
  ('00000000-0000-0000-0000-000000000002', 'clinician@example.invalid', now()),
  ('00000000-0000-0000-0000-000000000003', 'other@example.invalid', now()),
  ('00000000-0000-0000-0000-000000000004', 'new@example.invalid', now());
insert into public.clinics (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Clinic A'),
  ('10000000-0000-0000-0000-000000000002', 'Clinic B');
insert into public.clinic_members (user_id, clinic_id, role) values
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'admin'),
  ('00000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'clinician'),
  ('00000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'admin');
insert into public.clinic_backups (clinic_id, owner_id, payload) values
  ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','{"version":1,"data":{}}'),
  ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','{"version":1,"data":{}}');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
do $$
declare original integer; updated integer;
begin
  if exists (select 1 from public.clinic_backups) then raise exception 'clinician leaked a backup'; end if;
  begin
    update public.clinic_members set role = 'admin';
    raise exception 'clinician can self elevate';
  exception when insufficient_privilege then null; end;
  begin
    perform public.add_clinic_clinician('new@example.invalid');
    raise exception 'clinician can grant roles';
  exception when insufficient_privilege then null; end;
  original := public.save_clinic_backup(auth.uid(), '{"version":1,"data":{}}', 0);
  updated := public.save_clinic_backup(auth.uid(), '{"version":1,"data":{}}', original);
  if updated <= original then raise exception 'backup revision did not advance'; end if;
  begin
    perform public.save_clinic_backup(auth.uid(), '{"version":1,"data":{}}', original);
    raise exception 'stale overwrite accepted';
  exception when raise_exception then if sqlerrm <> 'backup_revision_conflict' then raise; end if; end;
  begin
    perform public.save_clinic_backup('00000000-0000-0000-0000-000000000001', '{"version":1,"data":{}}', 0);
    raise exception 'other account overwrite accepted';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.clinic_backups) <> 1 then raise exception 'clinician must see one backup'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
do $$
begin
  if (select count(*) from public.clinic_backups) <> 2 then raise exception 'admin must see only own clinic'; end if;
  perform public.add_clinic_clinician('new@example.invalid');
  if (select count(*) from public.list_clinic_members()) <> 3 then raise exception 'membership list is wrong'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', true);
do $$
begin
  if exists (select 1 from public.clinic_backups) then raise exception 'new clinician leaked a backup'; end if;
  if exists (select 1 from public.list_clinic_members()) then raise exception 'clinician leaked the member list'; end if;
end $$;
rollback;
