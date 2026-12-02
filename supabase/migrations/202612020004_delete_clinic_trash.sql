begin;

create function public.delete_clinic_trash(patient uuid, expected_expiry timestamptz)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  with removed as (
    delete from public.clinic_patients p
    using public.clinic_members m
    where m.user_id = (select auth.uid())
      and p.clinic_id = m.clinic_id
      and (m.role = 'admin' or p.owner_id = m.user_id)
      and p.id = patient
      and p.deleted_at + interval '30 days' = expected_expiry
    returning p.id
  )
  select exists (select 1 from removed);
$$;

revoke all on function public.delete_clinic_trash(uuid, timestamptz) from public, anon;
grant execute on function public.delete_clinic_trash(uuid, timestamptz) to authenticated;
notify pgrst, 'reload schema';

commit;
