begin;
create function public.clinic_overview()
returns jsonb
language sql stable security definer set search_path = '' as $$
  with requester as (
    select clinic_id from public.clinic_members where user_id = auth.uid() and role = 'admin'
  ), patients as (
    select p.id, p.owner_id from public.clinic_patients p join requester r on r.clinic_id = p.clinic_id
    where p.deleted_at is null
  ), sessions as (
    select s.value->>'test_id' test_id, s.value->>'ended_at' ended_at, s.value->>'status' status
    from requester r
    join public.clinic_backups b on b.clinic_id = r.clinic_id
    join public.clinic_members m on m.user_id = b.owner_id and m.clinic_id = r.clinic_id
    cross join lateral jsonb_array_elements(case when jsonb_typeof(b.payload #> '{data,test_sessions}') = 'array'
      then b.payload #> '{data,test_sessions}' else '[]'::jsonb end) s
    join patients p on p.owner_id = b.owner_id and s.value->>'patient_id' = 'clinic:' || p.owner_id::text || ':' || p.id::text
    where s.value->>'status' in ('completed', 'cancelled')
  )
  select jsonb_build_object(
    'clinicians', (select count(*) from public.clinic_members m where m.clinic_id = r.clinic_id and m.role = 'clinician'),
    'patients', (select count(*) from patients),
    'completed', (select count(*) from sessions where status = 'completed'),
    'cancelled', (select count(*) from sessions where status = 'cancelled'),
    'recent', coalesce((select jsonb_agg(to_jsonb(s) order by s.ended_at desc) from
      (select * from sessions where ended_at is not null order by ended_at desc limit 5) s), '[]'::jsonb)
  ) from requester r;
$$;
revoke all on function public.clinic_overview() from public, anon, authenticated;
grant execute on function public.clinic_overview() to authenticated;
notify pgrst, 'reload schema';
commit;
