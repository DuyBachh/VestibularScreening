begin;
-- Return only patients visible to the caller, together with their current owner's label.
create function public.visible_clinic_patients()
returns table(id uuid, name text, code text, birth_date text, gender text, notes text, owner_label text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.code, p.birth_date, p.gender, p.notes,
         coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'), ''), u.email::text)
  from public.clinic_members m
  join public.clinic_patients p on p.clinic_id = m.clinic_id
  join auth.users u on u.id = p.owner_id
  where m.user_id = (select auth.uid()) and (m.role = 'admin' or p.owner_id = m.user_id);
$$;
revoke all on function public.visible_clinic_patients() from public, anon;
grant execute on function public.visible_clinic_patients() to authenticated;
commit;
