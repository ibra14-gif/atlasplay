alter table atlas.staff add column full_name text check(length(trim(full_name)) between 1 and 100);

-- Only the server's Auth Admin API can set raw_app_meta_data.
create function atlas_api.on_admin_created() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  creator uuid := (new.raw_app_meta_data->>'atlas_created_by')::uuid;
  employee text := trim(new.raw_app_meta_data->>'atlas_employee');
begin
  perform 1 from atlas.staff where id=creator and role='supervisor' and active for share;
  if not found or employee is null then raise insufficient_privilege; end if;
  insert into atlas.staff(id,role,full_name) values(new.id,'admin',employee);
  insert into atlas.activity(actor,action,target) values(creator,'create_admin',new.id::text);
  return new;
end $$;
revoke all on function atlas_api.on_admin_created() from public,anon,authenticated,service_role;
create trigger atlas_create_admin after insert on auth.users
for each row when (new.raw_app_meta_data ? 'atlas_created_by')
execute function atlas_api.on_admin_created();

create function atlas_api.staff_directory() returns table(id uuid,email text,full_name text)
language plpgsql stable security definer set search_path='' as $$
begin
  if public.atlas_role() is distinct from 'supervisor' then raise insufficient_privilege; end if;
  return query select u.id,u.email::text,s.full_name from atlas.staff s join auth.users u on u.id=s.id
    where s.role='admin' and s.active order by lower(coalesce(s.full_name,u.email)),u.id;
end $$;
create function public.atlas_staff_directory() returns table(id uuid,email text,full_name text)
language sql stable security invoker set search_path='' as $$ select * from atlas_api.staff_directory() $$;
revoke all on function public.atlas_staff_directory(),atlas_api.staff_directory() from public,anon,authenticated,service_role;
grant execute on function public.atlas_staff_directory(),atlas_api.staff_directory() to authenticated;
