begin;
do $$
declare
  supervisor_id uuid:=gen_random_uuid();
  employee_id uuid:=gen_random_uuid();
  other_id uuid:=gen_random_uuid();
  employee_email text:=employee_id::text||'@example.invalid';
begin
  insert into auth.users(id) values(supervisor_id);
  insert into atlas.staff(id,role) values(supervisor_id,'supervisor');
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
    values(employee_id,employee_email,now(),jsonb_build_object('atlas_created_by',supervisor_id,'atlas_employee','Test'));
  perform set_config('request.jwt.claim.sub',employee_id::text,true);
  assert public.atlas_role()='admin';
  assert exists(select from atlas.activity where actor=supervisor_id and target=employee_id::text and action='create_admin');
  begin perform public.atlas_staff_directory(); raise exception 'admin can list accounts'; exception when insufficient_privilege then null; end;
  begin
    insert into auth.users(id,raw_app_meta_data) values(other_id,jsonb_build_object('atlas_created_by',employee_id,'atlas_employee','Test'));
    raise exception 'wrong creator accepted';
  exception when insufficient_privilege then null; end;
  assert not exists(select from auth.users where id=other_id);
  perform set_config('request.jwt.claim.sub',supervisor_id::text,true);
  assert exists(select from public.atlas_staff_directory() where id=employee_id and full_name='Test');
  perform public.atlas_set_admin(employee_email,false);
  perform set_config('request.jwt.claim.sub',employee_id::text,true);
  assert public.atlas_role() is null;
  perform set_config('request.jwt.claim.sub',supervisor_id::text,true);
  perform public.atlas_set_admin(employee_email,true);
  perform set_config('request.jwt.claim.sub',employee_id::text,true);
  assert public.atlas_role()='admin';
end $$;
rollback;
