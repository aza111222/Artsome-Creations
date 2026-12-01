-- User list for the Users page. Emails live in auth.users, which the browser cannot read,
-- so only a session whose active role is Owner or Admin gets them, through this function.

create function app_private.admin_list_users()
returns table (id uuid, display_name text, email text, status text, created_at timestamptz, roles text[])
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not app_private.is_user_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select p.id, p.display_name, u.email::text, p.status, p.created_at,
         coalesce(array_agg(r.role_key order by r.role_key) filter (where r.role_key is not null), '{}')
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.user_roles r on r.user_id = p.id
  group by p.id, u.email
  order by lower(p.display_name), p.id;
end
$$;

create function public.admin_list_users()
returns table (id uuid, display_name text, email text, status text, created_at timestamptz, roles text[])
language sql stable set search_path = ''
as $$ select * from app_private.admin_list_users() $$;

revoke all on function app_private.admin_list_users(), public.admin_list_users() from public, anon;
grant execute on function app_private.admin_list_users(), public.admin_list_users() to authenticated;
