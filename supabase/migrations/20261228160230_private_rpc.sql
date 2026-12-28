-- Security-definer implementation lives outside the Data API schemas.
create schema atlas_api;
revoke all on schema atlas_api from public;
grant usage on schema atlas_api to anon,authenticated,service_role;
create function atlas_api.atlas_admins() returns table(id uuid,email text)
language plpgsql stable security definer set search_path='' as $$
begin
  if public.atlas_role() is distinct from 'supervisor' then raise insufficient_privilege; end if;
  return query select u.id,u.email::text from auth.users u join atlas.staff s on s.id=u.id
    where s.role='admin' and s.active order by 2;
end $$;
create function atlas_api.atlas_set_admin(p_email text,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
declare target_id uuid;
begin
  if public.atlas_role() is distinct from 'supervisor' then raise insufficient_privilege; end if;
  select id into strict target_id from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null;
  insert into atlas.staff as s (id,role,active) values(target_id,'admin',p_active)
    on conflict (id) do update set active=p_active where s.role='admin';
  if not found then raise insufficient_privilege; end if;
  insert into atlas.activity(actor,action,target)
    values(auth.uid(),case when p_active then 'enable_admin' else 'disable_admin' end,target_id::text);
end $$;

alter function public.atlas_role() set schema atlas_api;
create function public.atlas_role() returns text
language sql stable security invoker set search_path=''
as $$ select atlas_api.atlas_role() $$;
revoke all on function public.atlas_role(),atlas_api.atlas_role() from public,anon,authenticated,service_role;
grant execute on function public.atlas_role(),atlas_api.atlas_role() to authenticated;

alter function public.atlas_catalog() set schema atlas_api;
create function public.atlas_catalog() returns jsonb
language sql stable security invoker set search_path=''
as $$ select atlas_api.atlas_catalog() $$;
revoke all on function public.atlas_catalog(),atlas_api.atlas_catalog() from public,anon,authenticated,service_role;
grant execute on function public.atlas_catalog(),atlas_api.atlas_catalog() to anon,authenticated;

alter function public.atlas_schedule(date) set schema atlas_api;
create function public.atlas_schedule(p_date date) returns table(room int,hour int)
language sql stable security invoker set search_path=''
as $$ select * from atlas_api.atlas_schedule($1) $$;
revoke all on function public.atlas_schedule(date),atlas_api.atlas_schedule(date) from public,anon,authenticated,service_role;
grant execute on function public.atlas_schedule(date),atlas_api.atlas_schedule(date) to anon,authenticated;

alter function public.atlas_guest(uuid,boolean) set schema atlas_api;
create function public.atlas_guest(p_token uuid,p_cancel boolean default false) returns jsonb
language sql security invoker set search_path=''
as $$ select atlas_api.atlas_guest($1,$2) $$;
revoke all on function public.atlas_guest(uuid,boolean),atlas_api.atlas_guest(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.atlas_guest(uuid,boolean),atlas_api.atlas_guest(uuid,boolean) to anon,authenticated;

alter function public.atlas_game(text,jsonb) set schema atlas_api;
create function public.atlas_game(p_id text,p_data jsonb) returns text
language sql security invoker set search_path=''
as $$ select atlas_api.atlas_game($1,$2) $$;
revoke all on function public.atlas_game(text,jsonb),atlas_api.atlas_game(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.atlas_game(text,jsonb),atlas_api.atlas_game(text,jsonb) to authenticated;

alter function public.atlas_staff_bookings() set schema atlas_api;
create function public.atlas_staff_bookings() returns setof jsonb
language sql stable security invoker set search_path=''
as $$ select * from atlas_api.atlas_staff_bookings() $$;
revoke all on function public.atlas_staff_bookings(),atlas_api.atlas_staff_bookings() from public,anon,authenticated,service_role;
grant execute on function public.atlas_staff_bookings(),atlas_api.atlas_staff_bookings() to authenticated;

alter function public.atlas_action(text,text) set schema atlas_api;
create function public.atlas_action(p_code text,p_action text) returns jsonb
language sql security invoker set search_path=''
as $$ select atlas_api.atlas_action($1,$2) $$;
revoke all on function public.atlas_action(text,text),atlas_api.atlas_action(text,text) from public,anon,authenticated,service_role;
grant execute on function public.atlas_action(text,text),atlas_api.atlas_action(text,text) to authenticated;

alter function public.atlas_reserve(jsonb,text) set schema atlas_api;
create function public.atlas_reserve(p_data jsonb,p_proof text default null) returns jsonb
language sql security invoker set search_path=''
as $$ select atlas_api.atlas_reserve($1,$2) $$;
revoke all on function public.atlas_reserve(jsonb,text),atlas_api.atlas_reserve(jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.atlas_reserve(jsonb,text),atlas_api.atlas_reserve(jsonb,text) to service_role;

create function public.atlas_admins() returns table(id uuid,email text)
language sql stable security invoker set search_path=''
as $$ select * from atlas_api.atlas_admins() $$;
revoke all on function public.atlas_admins(),atlas_api.atlas_admins() from public,anon,authenticated,service_role;
grant execute on function public.atlas_admins(),atlas_api.atlas_admins() to authenticated;

create function public.atlas_set_admin(p_email text,p_active boolean) returns void
language sql security invoker set search_path=''
as $$ select atlas_api.atlas_set_admin($1,$2) $$;
revoke all on function public.atlas_set_admin(text,boolean),atlas_api.atlas_set_admin(text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.atlas_set_admin(text,boolean),atlas_api.atlas_set_admin(text,boolean) to authenticated;
