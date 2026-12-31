-- Sheet occupancy is independent of customer bookings. Each entry encodes room * 100 + operational hour.
create table atlas.sheet_days (
  play_date date primary key,
  occupied int[] not null,
  synced_at timestamptz not null default now()
);
alter table atlas.sheet_days enable row level security;
revoke all on atlas.sheet_days from public,anon,authenticated;

create or replace function atlas_api.atlas_schedule(p_date date) returns table(room int,hour int)
language sql stable security definer set search_path='' as $$
  select s.room,s.slot from atlas.slots s where s.play_date=p_date
    and (s.booking_id is not null or p_date<>date '2026-12-28' or
         not exists(select from atlas.sheet_days where play_date=p_date))
  union
  select k/100,k%100 from atlas.sheet_days d cross join lateral unnest(d.occupied) k
    where d.play_date=p_date order by 1,2
$$;

create function atlas_api.sheet_dates() returns table(day date,synced timestamptz)
language sql stable security definer set search_path='' as $$
  select play_date,synced_at from atlas.sheet_days where play_date>=current_date-14 order by play_date
$$;
create function public.atlas_sheet_dates() returns table(day date,synced timestamptz)
language sql stable security invoker set search_path='' as $$select * from atlas_api.sheet_dates()$$;
revoke all on function public.atlas_sheet_dates(),atlas_api.sheet_dates() from public;
grant execute on function public.atlas_sheet_dates(),atlas_api.sheet_dates() to anon,authenticated;

-- Serialize updates with new requests, counter bookings and WhatsApp confirmations.
create function atlas.guard_sheet() returns trigger
language plpgsql security definer set search_path='' as $$
declare h int; last_hour int;
begin
  perform pg_advisory_xact_lock(82146,new.play_date-date '2000-01-01');
  if tg_table_name='slots' then h:=new.slot; last_hour:=h;
  else h:=new.start_hour; last_hour:=h+new.duration-1; end if;
  if exists(select from atlas.sheet_days d,unnest(d.occupied) k
    where d.play_date=new.play_date and k between new.room*100+h and new.room*100+last_hour)
  then raise unique_violation using message='sheet_slot_taken'; end if;
  return new;
end $$;
revoke all on function atlas.guard_sheet() from public,anon,authenticated;
create trigger sheet_booking before insert on atlas.bookings for each row execute function atlas.guard_sheet();
create trigger sheet_confirm before insert on atlas.slots for each row execute function atlas.guard_sheet();

create function atlas_api.sheet_replace(p_day date,p_slots int[]) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_day is null or p_slots is null or cardinality(p_slots)>119 or exists(
    select from unnest(p_slots) k where k is null or k/100 not between 7 and 13 or k%100 not between 9 and 25
  ) then raise exception 'invalid_schedule'; end if;
  perform pg_advisory_xact_lock(82146,p_day-date '2000-01-01');
  insert into atlas.sheet_days(play_date,occupied) values(p_day,p_slots)
    on conflict(play_date) do update set occupied=excluded.occupied,synced_at=now();
end $$;
create function public.atlas_sheet_replace(p_day date,p_slots int[]) returns void
language sql security invoker set search_path='' as $$ select atlas_api.sheet_replace($1,$2) $$;
revoke all on function public.atlas_sheet_replace(date,int[]),atlas_api.sheet_replace(date,int[]) from public,anon,authenticated;
grant execute on function public.atlas_sheet_replace(date,int[]),atlas_api.sheet_replace(date,int[]) to service_role;

-- The workbook ID stays in the private schema. Only the scheduler can initiate a pull.
create table atlas.sheet_config (
  singleton boolean primary key default true check(singleton),
  workbook text not null check(workbook ~ '^[a-zA-Z0-9_-]+$'),
  endpoint text not null check(endpoint ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/sheet-sync$'),
  secret uuid not null default gen_random_uuid(),
  started timestamptz
);
alter table atlas.sheet_config enable row level security;
revoke all on atlas.sheet_config from public,anon,authenticated;
create function atlas_api.sheet_claim(p_key uuid) returns text
language sql security definer set search_path='' as $$
  update atlas.sheet_config set started=now() where secret=p_key
    and (started is null or started<now()-interval '45 seconds') returning workbook
$$;
create function public.atlas_sheet_claim(p_key uuid) returns text
language sql security invoker set search_path='' as $$select atlas_api.sheet_claim($1)$$;
revoke all on function public.atlas_sheet_claim(uuid),atlas_api.sheet_claim(uuid) from public,anon,authenticated;
grant execute on function public.atlas_sheet_claim(uuid),atlas_api.sheet_claim(uuid) to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create function atlas.pull_sheet() returns bigint
language sql security invoker set search_path='' as $$
  select net.http_post(url:=endpoint,headers:=jsonb_build_object('Content-Type','application/json','x-atlas-job',secret),
    body:='{}'::jsonb,timeout_milliseconds:=50000) from atlas.sheet_config
$$;
revoke all on function atlas.pull_sheet() from public,anon,authenticated,service_role;
select cron.schedule('atlas-sheet-sync','*/3 * * * *','select atlas.pull_sheet()');
