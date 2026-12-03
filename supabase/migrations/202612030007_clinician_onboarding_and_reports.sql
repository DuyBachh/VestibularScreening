begin;

-- Automatic enrollment is only defined for an installation with one clinic.
create function public.enroll_single_clinic_clinician()
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.clinic_members (user_id, clinic_id, role)
  select u.id, c.id, 'clinician'
  from auth.users u cross join public.clinics c
  where u.id = auth.uid() and u.email_confirmed_at is not null
    and u.deleted_at is null and not u.is_sso_user
    and (select count(*) from public.clinics) = 1
  on conflict (user_id) do nothing;
end;
$$;

create or replace function public.enroll_confirmed_clinician()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and new.deleted_at is null and not new.is_sso_user then
    insert into public.clinic_members (user_id, clinic_id, role)
    select new.id, c.id, 'clinician' from public.clinics c
    where (select count(*) from public.clinics) = 1
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.enroll_confirmed_clinician() from public, anon, authenticated;
create or replace trigger enroll_confirmed_clinician
after insert or update of email_confirmed_at on auth.users
for each row execute function public.enroll_confirmed_clinician();

create function public.clinic_patient_session(p_patient uuid, p_session text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'patient', jsonb_build_object('id', p.id, 'name', p.name, 'code', p.code, 'birth_date', p.birth_date, 'gender', p.gender),
    'session', s || jsonb_build_object('patient_id', p.id, 'patient_name', p.name, 'patient_code', p.code)
  )
  from public.clinic_members requester
  join public.clinic_patients p on p.clinic_id = requester.clinic_id and p.id = p_patient
  join public.clinic_members m on m.user_id = p.owner_id and m.clinic_id = p.clinic_id
  join public.clinic_backups b on b.clinic_id = p.clinic_id and b.owner_id = m.user_id
  cross join lateral jsonb_array_elements(case when jsonb_typeof(b.payload #> '{data,test_sessions}') = 'array'
    then b.payload #> '{data,test_sessions}' else '[]'::jsonb end) s
  where requester.user_id = auth.uid() and requester.role = 'admin' and p.deleted_at is null
    and s->>'id' = p_session
    and s->>'patient_id' = 'clinic:' || p.owner_id::text || ':' || p.id::text
    and exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(b.payload #> '{data,patients}') = 'array'
        then b.payload #> '{data,patients}' else '[]'::jsonb end) bp
      where bp->>'id' = s->>'patient_id' and bp->>'deleted_at' is null
    )
  limit 1;
$$;

revoke all on function public.enroll_single_clinic_clinician(), public.clinic_patient_session(uuid, text) from public, anon, authenticated;
grant execute on function public.enroll_single_clinic_clinician(), public.clinic_patient_session(uuid, text) to authenticated;
notify pgrst, 'reload schema';
commit;
