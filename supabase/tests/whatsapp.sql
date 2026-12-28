begin;
insert into auth.users(id) values('00000000-0000-4000-8000-000000000082');
insert into atlas.staff(id,role) values('00000000-0000-4000-8000-000000000082','admin');
set local role anon;
do $$ begin
  begin perform public.atlas_wa_request('{}','test'); raise exception 'guest write'; exception when insufficient_privilege then null; end;
  begin perform public.atlas_wa_decide('test',true,null); raise exception 'guest approve'; exception when insufficient_privilege then null; end;
end $$;
set local role service_role;
do $$ declare
  data jsonb:=jsonb_build_object('name','Test Inbox','phone','081234567801','vipRoom',13,'roomId','vip-ps5',
    'date',current_date+271,'start',22,'duration',2,'games',jsonb_build_array('gtavi'),
    'requestId',gen_random_uuid(),'feedback','Test','memberDetail','A12');
  receipt jsonb;
begin
  receipt:=public.atlas_wa_request(data,'test');
  assert receipt->>'status'='Menunggu konfirmasi' and receipt->>'code' is not null;
  assert public.atlas_wa_request(data,'test')=receipt;
  assert public.atlas_wa_request(data||jsonb_build_object('requestId',gen_random_uuid()),'test')->>'error'='duplicate';
  perform set_config('test.first',receipt->>'code',true);
  receipt:=public.atlas_wa_request(data||jsonb_build_object('requestId',gen_random_uuid(),'phone','081234567802'),'test');
  perform set_config('test.second',receipt->>'code',true);
  receipt:=public.atlas_wa_request(data||jsonb_build_object('requestId',gen_random_uuid(),'start',24,'games','[]'::jsonb,'roomId','vip-switch'),'test');
  perform set_config('test.third',receipt->>'code',true);
end $$;
set local role authenticated;
do $$ declare c text:=current_setting('test.first'); s text:=current_setting('test.second'); t text:=current_setting('test.third');
begin
  begin perform public.atlas_wa_decide(c,true,null); raise exception 'no role'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000082',true);
  assert not exists(select from public.atlas_schedule(current_date+271) where room=13 and hour>=22);
  assert exists(select from public.atlas_staff_bookings() b where b->>'code'=c and b->>'memberDetail'='A12' and b->>'feedback'='Test');
  perform public.atlas_wa_decide(c,true,1);
  assert (select count(*) from public.atlas_schedule(current_date+271) where room=13 and hour>=22)=2;
  assert exists(select from public.atlas_staff_bookings() b where b->>'code'=c and b->>'total'='40000' and b->>'status'='Terkonfirmasi');
  begin perform public.atlas_wa_decide(s,true,null); raise exception 'double'; exception when unique_violation then null; end;
  perform public.atlas_wa_decide(s,false,null);
  perform public.atlas_wa_decide(t,true,50000);
  assert exists(select from public.atlas_staff_bookings() b where b->>'code'=t and b->>'total'='50000' and b->>'roomId'='vip-switch');
  perform public.atlas_action(c,'start');
  perform public.atlas_action(c,'finish');
end $$;
rollback;
