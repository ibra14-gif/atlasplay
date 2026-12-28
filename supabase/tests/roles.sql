-- Use only in an isolated test project. Run as postgres. No rows survive.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into atlas.staff(id,role) values
('00000000-0000-4000-8000-000000000001','admin'),
('00000000-0000-4000-8000-000000000002','supervisor');
set local role anon;
do $$ begin
  assert jsonb_array_length(public.atlas_catalog())=12;
  begin perform * from atlas.bookings; raise exception 'guest read private data'; exception when insufficient_privilege then null; end;
  begin perform public.atlas_staff_bookings(); raise exception 'guest listed bookings'; exception when insufficient_privilege then null; end;
  begin perform public.atlas_reserve('{}'); raise exception 'client bypassed server'; exception when insufficient_privilege then null; end;
end $$;
set local role service_role;
do $$
declare
  payload jsonb := jsonb_build_object('name','Test','phone','081234567890','date',current_date+3,
   'vipRoom',8,'start',23,'duration',2,'games',jsonb_build_array('fc25'),'total',1);
  receipt jsonb;
begin
  receipt:=public.atlas_reserve(payload,'10000000-0000-4000-8000-000000000000.png');
  assert receipt->>'total'='30000';
  assert receipt#>>'{gameTitles,0}'='EA Sports FC 25';
  perform set_config('test.code',receipt->>'code',true);
  perform set_config('test.token',receipt->>'token',true);
  begin perform public.atlas_reserve(payload||'{"start":24}'); raise exception 'overlap accepted';
  exception when unique_violation then null; end;
  begin perform public.atlas_reserve(payload||'{"vipRoom":9,"games":["gtavi"]}'); raise exception 'wrong console';
  exception when no_data_found then null; end;
  perform public.atlas_reserve(payload||'{"vipRoom":9}');
end $$;
set local role authenticated;
do $$ begin
  assert public.atlas_role() is null;
  begin perform public.atlas_staff_bookings(); raise exception 'unassigned user'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
  assert public.atlas_role()='admin';
  assert (select count(*) from public.atlas_staff_bookings())=2;
  assert (select count(*) from public.atlas_schedule(current_date+3))=4;
  begin perform public.atlas_game('fc25',null); raise exception 'admin removed game'; exception when insufficient_privilege then null; end;
  perform public.atlas_action(current_setting('test.code'),'verify');
end $$;
set local role anon;
do $$ declare receipt jsonb; begin
  receipt:=public.atlas_guest(current_setting('test.token')::uuid,true);
  assert receipt->>'cancelBy'='Pelanggan' and not (receipt ? 'phone');
  assert (select count(*) from public.atlas_schedule(current_date+3))=4;
end $$;
set local role authenticated;
do $$ begin
  begin perform public.atlas_action(current_setting('test.code'),'approve'); raise exception 'admin self approval'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
  perform public.atlas_game('fc25',null);
  assert jsonb_array_length(public.atlas_catalog())=11;
  assert public.atlas_guest(current_setting('test.token')::uuid)#>>'{gameTitles,0}'='EA Sports FC 25';
  perform public.atlas_action(current_setting('test.code'),'approve');
  assert (select count(*) from public.atlas_schedule(current_date+3))=2;
end $$;
rollback;
