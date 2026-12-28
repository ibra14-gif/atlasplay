-- Legacy schedule blocks have no customer record or financial value.
alter table atlas.slots alter column booking_id drop not null;
create table atlas.request_limits (
  key_hash text primary key,
  since timestamptz not null,
  hits int not null
);
alter table atlas.request_limits enable row level security;
revoke all on atlas.request_limits from public,anon,authenticated;

create function atlas_api.check_reserve(p_address text,p_phone text) returns boolean
language plpgsql security definer set search_path='' as $$
declare k text; current_hits int; stamp timestamptz:=clock_timestamp();
begin
  if nullif(trim(p_address),'') is null or p_phone is null or p_phone !~ '^(0|[+]?62)8[0-9]{7,13}$' then return false; end if;
  delete from atlas.request_limits where since < stamp - interval '1 hour';
  foreach k in array array['ip:'||p_address,'phone:'||regexp_replace(p_phone,'^(0|[+]?62)','')] loop
    insert into atlas.request_limits as r values(encode(sha256(convert_to(k,'UTF8')),'hex'),stamp,1)
      on conflict(key_hash) do update set
        since=case when r.since <= stamp - interval '10 minutes' then stamp else r.since end,
        hits=case when r.since <= stamp - interval '10 minutes' then 1 else r.hits+1 end
      returning hits into current_hits;
    if current_hits > (case when k like 'ip:%' then 20 else 6 end) then return false; end if;
  end loop;
  return true;
end $$;

create function public.atlas_check_reserve(p_address text,p_phone text) returns boolean
language sql security invoker set search_path='' as $$ select atlas_api.check_reserve($1,$2) $$;
revoke all on function public.atlas_check_reserve(text,text),atlas_api.check_reserve(text,text) from public,anon,authenticated;
grant execute on function public.atlas_check_reserve(text,text),atlas_api.check_reserve(text,text) to service_role;
