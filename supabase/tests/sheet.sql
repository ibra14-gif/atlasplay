begin;
set local role anon;
do $$ begin
  begin perform public.atlas_sheet_replace(current_date+10,array[710]); raise exception 'unauthorized'; exception when insufficient_privilege then null; end;
end $$;
set local role service_role;
do $$ declare
  d date:=current_date+10;
  data jsonb:=jsonb_build_object('vipRoom',7,'date',d,'start',9,'duration',2,'name','Test','phone','08123456789','games','[]'::jsonb);
begin
  perform public.atlas_sheet_replace(d,array[710,1325]);
  begin perform public.atlas_reserve(data); raise exception 'overlap'; exception when unique_violation then null; end;
  perform public.atlas_sheet_replace(d,array[1325]);
  perform public.atlas_reserve(data);
  perform public.atlas_sheet_replace(d,array[709,1325]);
end $$;
set local role anon;
do $$ begin
  assert (select count(*) from public.atlas_schedule(current_date+10))=3;
end $$;
set local role service_role;
select public.atlas_sheet_replace(current_date+10,'{}');
set local role anon;
do $$ begin
  assert (select count(*) from public.atlas_schedule(current_date+10))=2;
end $$;
rollback;
