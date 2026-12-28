begin;
insert into auth.users(id) values('00000000-0000-4000-8000-000000000071');
insert into atlas.staff(id,role) values('00000000-0000-4000-8000-000000000071','admin');
set local role anon;
do $$ begin
  begin perform public.atlas_counter_reserve('{}',null); raise exception 'anonymous accepted'; exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
do $$ declare receipt jsonb;
begin
  begin perform public.atlas_counter_reserve('{}',null); raise exception 'unassigned accepted'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000071',true);
  receipt:=public.atlas_counter_reserve(jsonb_build_object('vipRoom',13,'name','Test','phone','08123456789',
    'date',current_date+100,'duration',2,'start',22,'dp',false,'games',jsonb_build_array('gtavi')),null);
  assert receipt->>'total'='40000';
  assert (select count(*) from public.atlas_schedule(current_date+100) where room=13 and hour in (22,23))=2;
  perform public.atlas_action(receipt->>'code','start');
  perform public.atlas_action(receipt->>'code','finish');
  assert public.atlas_guest((receipt->>'token')::uuid)->>'status'='Selesai';
end $$;
rollback;
