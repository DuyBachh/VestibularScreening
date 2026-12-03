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
insert into public.clinic_patients (id, clinic_id, owner_id, name, code, gender) values
  ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','Fixture A','A',chr(78)||chr(97)||chr(109)),
  ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','Fixture B','B',chr(78)||chr(97)||chr(109));
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
do $$
declare original integer; updated integer;
begin
  if exists (select 1 from public.clinic_backups) then raise exception 'clinician leaked a backup'; end if;
  if (select count(*) from public.clinic_patients) <> 1 then raise exception 'clinician patient scope is wrong'; end if;
  if exists (select 1 from public.list_clinic_accounts()) then raise exception 'clinician leaked accounts'; end if;
  if public.clinic_overview() is not null then raise exception 'clinician leaked clinic overview'; end if;
  begin
    perform public.set_clinic_account_role(auth.uid(), 'admin');
    raise exception 'clinician can self elevate through RPC';
  exception when insufficient_privilege then null; end;
  begin
    update public.clinic_members set role = 'admin';
    raise exception 'clinician can self elevate';
  exception when insufficient_privilege then null; end;
  begin
    perform public.add_clinic_clinician('new@example.invalid');
    raise exception 'clinician can grant roles';
  exception when insufficient_privilege then null; end;
  original := public.save_clinic_backup(auth.uid(), '{"version":1,"data":{}}', 0);
  updated := public.save_clinic_backup(auth.uid(), '{"version":1,"data":{"patients":[{"id":"clinic:00000000-0000-0000-0000-000000000002:20000000-0000-0000-0000-000000000002"}],"test_sessions":[{"id":"fixture-session","patient_id":"clinic:00000000-0000-0000-0000-000000000002:20000000-0000-0000-0000-000000000002","status":"completed","ended_at":"2026-12-02T07:00:00Z","test_id":"okn"}]}}', original);
  if exists (select 1 from public.clinic_patient_history('20000000-0000-0000-0000-000000000002')) then raise exception 'clinician accessed admin history RPC'; end if;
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
  if (select count(*) from public.list_clinic_accounts()) <> 2 then raise exception 'admin account scope is wrong'; end if;
  if public.clinic_overview()->>'patients' is distinct from '1'
    or public.clinic_overview()->>'clinicians' is distinct from '1'
    or public.clinic_overview()->>'completed' is distinct from '1'
    or public.clinic_overview() #>> '{recent,0,test_id}' is distinct from 'okn'
  then raise exception 'admin overview counts are wrong'; end if;
  if (select count(*) from public.clinic_patient_history('20000000-0000-0000-0000-000000000002')) <> 1 then raise exception 'admin cannot read clinic history'; end if;
  if exists (select 1 from public.clinic_patient_history('20000000-0000-0000-0000-000000000003')) then raise exception 'other clinic history leaked'; end if;
  begin
    perform public.set_clinic_account_role('00000000-0000-0000-0000-000000000004', 'admin');
    raise exception 'role change enrolled an unrelated account';
  exception when insufficient_privilege then null; end;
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
