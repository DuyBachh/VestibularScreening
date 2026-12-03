begin;

create function public.list_clinic_accounts()
returns table (id uuid, email text, role text, confirmed boolean)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, member.role, u.email_confirmed_at is not null
  from public.clinic_members requester
  cross join auth.users u
  left join public.clinic_members member on member.user_id = u.id
  where requester.user_id = auth.uid() and requester.role = 'admin'
    and (member.user_id is null or member.clinic_id = requester.clinic_id)
    and u.deleted_at is null and not u.is_sso_user and u.email is not null
  order by u.email, u.id;
$$;

create function public.set_clinic_account_role(p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  clinic uuid;
begin
  select clinic_id into clinic from public.clinic_members
    where user_id = auth.uid() and role = 'admin' for share;
  if clinic is null then raise exception 'clinic_permission_denied' using errcode = '42501'; end if;
  if p_user_id = auth.uid() then raise exception 'cannot_change_own_role' using errcode = '42501'; end if;
  if p_role is null or p_role not in ('admin', 'clinician') then
    raise exception 'invalid_clinic_role' using errcode = '22023';
  end if;
  perform 1 from auth.users where id = p_user_id and email is not null
    and email_confirmed_at is not null and deleted_at is null and not is_sso_user for share;
  if not found then raise exception 'confirmed_account_required'; end if;

  insert into public.clinic_members as member (user_id, clinic_id, role)
  values (p_user_id, clinic, p_role)
  on conflict (user_id) do update set role = excluded.role
    where member.clinic_id = excluded.clinic_id;
  if not found then raise exception 'account_already_in_clinic'; end if;
end;
$$;

revoke all on function public.list_clinic_accounts(), public.set_clinic_account_role(uuid, text) from public, anon, authenticated;
grant execute on function public.list_clinic_accounts(), public.set_clinic_account_role(uuid, text) to authenticated;

commit;
