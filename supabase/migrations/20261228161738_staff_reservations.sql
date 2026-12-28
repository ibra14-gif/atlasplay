-- Only active staff can create bookings at the counter.
create policy atlas_put_staff_proof on storage.objects for insert to authenticated
with check (bucket_id='atlas-proofs' and (select public.atlas_role()) in ('admin','supervisor')
  and name ~ '^[a-f0-9-]{36}[.](jpg|png)$');

create function atlas_api.counter_reserve(p_data jsonb,p_proof text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare receipt jsonb;
begin
  if public.atlas_role() is null then raise insufficient_privilege; end if;
  if (p_data->>'dp')::boolean is distinct from (p_proof is not null) then raise exception 'proof_missing'; end if;
  if p_proof is not null and not exists (
    select 1 from storage.objects where bucket_id='atlas-proofs'
    and name=p_proof and owner_id=auth.uid()::text
  ) then raise insufficient_privilege; end if;
  receipt:=atlas_api.atlas_reserve(p_data,p_proof);
  insert into atlas.activity(actor,action,target) values(auth.uid(),'counter_reserve',receipt->>'code');
  return receipt;
end $$;
create function public.atlas_counter_reserve(p_data jsonb,p_proof text) returns jsonb
language sql security invoker set search_path='' as $$ select atlas_api.counter_reserve($1,$2) $$;
revoke all on function public.atlas_counter_reserve(jsonb,text),atlas_api.counter_reserve(jsonb,text) from public,anon,authenticated;
grant execute on function public.atlas_counter_reserve(jsonb,text),atlas_api.counter_reserve(jsonb,text) to authenticated;
