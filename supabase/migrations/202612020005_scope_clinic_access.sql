begin;

create or replace function public.list_clinic_accounts()
returns table (id uuid, email text, role text, confirmed boolean)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, member.role, u.email_confirmed_at is not null
  from public.clinic_members requester
  join public.clinic_members member on member.clinic_id = requester.clinic_id
  join auth.users u on u.id = member.user_id
  where requester.user_id = auth.uid() and requester.role = 'admin'
    and u.deleted_at is null and not u.is_sso_user and u.email is not null
  order by u.email, u.id;
$$;

create or replace function public.set_clinic_account_role(p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  clinic uuid;
begin
  select clinic_id into clinic from public.clinic_members
    where user_id = auth.uid() and role = 'admin' for share;
  if clinic is null or p_user_id = auth.uid() then
    raise exception 'clinic_permission_denied' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('admin', 'clinician') then
    raise exception 'invalid_clinic_role' using errcode = '22023';
  end if;
  update public.clinic_members m set role = p_role
  where m.user_id = p_user_id and m.clinic_id = clinic
    and exists (select 1 from auth.users u where u.id = m.user_id
      and u.email_confirmed_at is not null and u.deleted_at is null and not u.is_sso_user);
  if not found then raise exception 'clinic_permission_denied' using errcode = '42501'; end if;
end;
$$;

-- Backups remain opt-in. Return only the active patient's sessions from its owner's backup.
create function public.clinic_patient_history(p_patient uuid)
returns table (id text, test_id text, ended_at text, elapsed_ms text, status text, notes text)
language sql stable security definer set search_path = '' as $$
  select s->>'id', s->>'test_id', s->>'ended_at', s->>'elapsed_ms', s->>'status', s->>'notes'
  from public.clinic_members requester
  join public.clinic_patients p on p.clinic_id = requester.clinic_id and p.id = p_patient
  join public.clinic_members owner on owner.user_id = p.owner_id and owner.clinic_id = p.clinic_id
  join public.clinic_backups backup on backup.clinic_id = p.clinic_id and backup.owner_id = owner.user_id
  cross join lateral jsonb_array_elements(case
    when jsonb_typeof(backup.payload #> '{data,test_sessions}') = 'array'
    then backup.payload #> '{data,test_sessions}' else '[]'::jsonb end) s
  where requester.user_id = auth.uid() and requester.role = 'admin'
    and p.deleted_at is null and p.owner_id <> requester.user_id
    and s->>'patient_id' = 'clinic:' || p.owner_id::text || ':' || p.id::text
    and exists (
      select 1 from jsonb_array_elements(case
        when jsonb_typeof(backup.payload #> '{data,patients}') = 'array'
        then backup.payload #> '{data,patients}' else '[]'::jsonb end) bp
      where bp->>'id' = s->>'patient_id' and bp->>'deleted_at' is null
    );
$$;

revoke all on function public.clinic_patient_history(uuid) from public, anon, authenticated;
grant execute on function public.clinic_patient_history(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
