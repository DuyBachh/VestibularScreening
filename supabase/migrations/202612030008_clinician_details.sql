begin;

create function public.clinic_clinician_details(p_clinician uuid)
returns table (full_name text, specialty text, workplace text, patient_count bigint)
language sql stable security definer set search_path = '' as $$
  select u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'specialty',
    u.raw_user_meta_data->>'workplace',
    (select count(*) from public.clinic_patients p
      where p.clinic_id = member.clinic_id and p.owner_id = member.user_id and p.deleted_at is null)
  from public.clinic_members requester
  join public.clinic_members member on member.clinic_id = requester.clinic_id
  join auth.users u on u.id = member.user_id
  where requester.user_id = auth.uid() and requester.role = 'admin'
    and member.user_id = p_clinician and member.role = 'clinician'
    and u.deleted_at is null and u.email_confirmed_at is not null;
$$;

revoke all on function public.clinic_clinician_details(uuid) from public, anon, authenticated;
grant execute on function public.clinic_clinician_details(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
