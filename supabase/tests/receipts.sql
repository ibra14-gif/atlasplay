-- Run on an isolated database after migrations.
begin;
insert into auth.users(id) values('00000000-0000-4000-8000-000000000091');
insert into atlas.staff(id,role) values('00000000-0000-4000-8000-000000000091','admin');
do $$ declare past atlas.bookings;
begin
  insert into atlas.bookings(room,play_date,start_hour,duration,customer,phone,member,total,status,wa_id,wa_console)
    values(7,current_date-3,9,1,'Test','081234567850','Non-member',21000,'Menunggu konfirmasi',gen_random_uuid(),'vip-ps5')
    returning * into past;
  assert atlas.snapshot(past)->>'status'='Kedaluwarsa';
  assert not exists(select from atlas.slots where booking_id=past.id);
end $$;
set local role service_role;
do $$ declare
  data jsonb:=jsonb_build_object('name','Test','phone','081234567850','vipRoom',7,'roomId','vip-switch',
    'date',current_date+213,'start',24,'duration',2,'games','[]'::jsonb,'requestId',gen_random_uuid());
  first_req jsonb; second_req jsonb;
begin
  first_req:=public.atlas_wa_request(data,'receipt-test');
  assert (first_req->>'token')::uuid is not null;
  assert first_req=public.atlas_wa_request(data,'receipt-test');
  assert public.atlas_wa_request(data||jsonb_build_object('requestId',gen_random_uuid()),'receipt-test')='{"error":"duplicate"}'::jsonb;
  second_req:=public.atlas_wa_request(data||jsonb_build_object('requestId',gen_random_uuid(),'vipRoom',8),'receipt-test');
  perform set_config('test.token',first_req->>'token',true);
  perform set_config('test.code',first_req->>'code',true);
  perform set_config('test.other',second_req->>'token',true);
end $$;
set local role anon;
do $$ declare b jsonb; begin
  b:=public.atlas_guest(current_setting('test.token')::uuid);
  assert b->>'roomId'='vip-switch' and b->>'status'='Menunggu konfirmasi';
  assert not (b ?| array['phone','token','feedback','memberDetail']);
  assert public.atlas_withdraw(current_setting('test.other')::uuid)->>'status'='Dibatalkan';
  begin perform atlas_api.wa_receipt('{}','test'); raise exception 'direct access'; exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
do $$ begin
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000091',true);
  assert not exists(select from public.atlas_staff_bookings() b where b ?| array['token','wa_id','guest_token']);
  perform public.atlas_wa_decide(current_setting('test.code'),true,35000);
end $$;
set local role anon;
do $$ declare b jsonb; begin
  b:=public.atlas_guest(current_setting('test.token')::uuid);
  assert b->>'total'='35000' and b->>'status'='Terkonfirmasi' and b->>'roomId'='vip-switch';
  begin
    perform public.atlas_withdraw(current_setting('test.token')::uuid);
    raise exception 'stale withdrawal';
  exception when no_data_found then null; end;
  assert public.atlas_guest(current_setting('test.token')::uuid,true)->>'status'='Dibatalkan';
  assert not exists(select from public.atlas_schedule(current_date+213) where room=7 and hour>=24);
end $$;
rollback;
