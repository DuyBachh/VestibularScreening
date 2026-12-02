begin;
alter table public.clinic_patients add column deleted_at timestamptz;
create index clinic_patient_trash_expiry on public.clinic_patients(deleted_at) where deleted_at is not null;
create or replace function public.visible_clinic_patients()
returns table(id uuid,name text,code text,birth_date text,gender text,notes text,owner_label text)
language sql stable security definer set search_path='' as $$
 select p.id,p.name,p.code,p.birth_date,p.gender,p.notes,coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'),''),u.email::text)
 from public.clinic_members m join public.clinic_patients p on p.clinic_id=m.clinic_id join auth.users u on u.id=p.owner_id
 where m.user_id=auth.uid() and (m.role='admin' or p.owner_id=m.user_id) and p.deleted_at is null;
$$;
create function public.clinic_patient_trash()
returns table(id uuid,name text,code text,owner_label text,expires_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.name,p.code,coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'),''),u.email::text),p.deleted_at+interval '30 days'
 from public.clinic_members m join public.clinic_patients p on p.clinic_id=m.clinic_id join auth.users u on u.id=p.owner_id
 where m.user_id=auth.uid() and (m.role='admin' or p.owner_id=m.user_id) and p.deleted_at>now()-interval '30 days';
$$;
create function public.change_clinic_patient_trash(patient uuid, restore boolean)
returns boolean language sql volatile security definer set search_path='' as $$
 with changed as (update public.clinic_patients p set deleted_at=case when restore then null else now() end
 from public.clinic_members m where m.user_id=auth.uid() and p.clinic_id=m.clinic_id and (m.role='admin' or p.owner_id=m.user_id)
 and p.id=patient and ((restore and p.deleted_at>now()-interval '30 days') or (not restore and p.deleted_at is null)) returning p.id)
 select exists(select from changed);
$$;
revoke all on function public.clinic_patient_trash(),public.change_clinic_patient_trash(uuid,boolean) from public,anon;
grant execute on function public.clinic_patient_trash(),public.change_clinic_patient_trash(uuid,boolean) to authenticated;
alter policy clinic_patient_access on public.clinic_patients using (deleted_at is null and exists(select 1 from public.clinic_members m where m.user_id=auth.uid() and m.clinic_id=clinic_patients.clinic_id and (m.role='admin' or m.user_id=clinic_patients.owner_id)));
create extension if not exists pg_cron;
select cron.schedule('clinic-patient-trash-expiry','*/5 * * * *',$job$delete from public.clinic_patients where deleted_at<=now()-interval '30 days'$job$);
notify pgrst,'reload schema';
commit;
