begin;
create table public.clinic_patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  code text not null check (length(code) between 1 and 32),
  birth_date text not null default '',
  gender text not null check (gender in ('Nam','Nữ')),
  notes text not null default '' check(length(notes)<=1000),
  unique (clinic_id,owner_id,code)
);
alter table public.clinic_patients enable row level security;
revoke all on public.clinic_patients from public, anon, authenticated;
grant select, insert(clinic_id,name,code,birth_date,gender,notes), update(name,code,birth_date,gender,notes) on public.clinic_patients to authenticated;
create policy clinic_patient_access on public.clinic_patients for all to authenticated
using (exists (select 1 from public.clinic_members m where m.user_id = (select auth.uid())
  and m.clinic_id = clinic_patients.clinic_id and (m.role = 'admin' or m.user_id = clinic_patients.owner_id)))
with check (exists (select 1 from public.clinic_members m where m.user_id = (select auth.uid())
  and m.clinic_id = clinic_patients.clinic_id and (m.role = 'admin' or m.user_id = clinic_patients.owner_id)));
commit;
