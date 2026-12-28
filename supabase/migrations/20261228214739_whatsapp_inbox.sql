-- A WhatsApp request has no slots until an active administrator accepts it.
alter table atlas.bookings
  add column wa_id uuid unique,
  add column wa_console text check (wa_console in ('vip-ps4','vip-ps5','vip-switch')),
  add column member_detail text check(length(member_detail)<=60),
  add column feedback text check(length(feedback)<=300),
  drop constraint bookings_status_check,
  add constraint bookings_status_check check(status in
    ('Menunggu konfirmasi','Ditolak','Terkonfirmasi','Berlangsung','Dibatalkan','Dilepas','Selesai')),
  alter column total drop not null,
  add constraint wa_price check(total is not null or
    (wa_console is not distinct from 'vip-switch' and status in ('Menunggu konfirmasi','Ditolak')));
create index wa_inbox on atlas.bookings(created_at) where wa_id is not null;
create unique index wa_pending_once on atlas.bookings(phone,room,play_date,start_hour)
  where status='Menunggu konfirmasi';

create function atlas_api.wa_request(p_data jsonb,p_address text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  ref uuid := (p_data->>'requestId')::uuid;
  d date := (p_data->>'date')::date; h int := (p_data->>'start')::int;
  n int := (p_data->>'duration')::int; vip int := (p_data->>'vipRoom')::int;
  tel text := regexp_replace(p_data->>'phone','^[+]?62','0');
  model text := p_data->>'roomId'; detail text := trim(p_data->>'memberDetail');
  b atlas.bookings; price int; starts timestamp := d + h*interval '1 hour';
begin
  if ref is null or model is null or not atlas_api.check_reserve(p_address,tel) then
    return jsonb_build_object('error','limit');
  end if;
  perform pg_advisory_xact_lock(8174501);
  select * into b from atlas.bookings where wa_id=ref;
  if found then return jsonb_build_object('code',b.code,'status',b.status); end if;
  if (select count(*) from atlas.bookings where wa_id is not null and created_at>now()-interval '10 minutes')>=100
    then return jsonb_build_object('error','limit'); end if;
  if starts<=timezone('Asia/Jakarta',now()) or d>timezone('Asia/Jakarta',now())::date+365
    or exists(select from atlas.slots where room=vip and play_date=d and slot>=h and slot<h+n)
    then return jsonb_build_object('error','slot'); end if;
  select t.price into strict price from atlas.rooms r join atlas.rates t using(console)
    where r.room=vip and t.duration=n and (model='vip-switch' or model='vip-'||lower(r.console));
  if jsonb_typeof(p_data->'games') is distinct from 'array' or jsonb_array_length(p_data->'games')>100
    then raise exception 'games'; end if;
  insert into atlas.bookings(wa_id,wa_console,member_detail,feedback,room,play_date,start_hour,duration,
    customer,phone,member,total,status)
  values(ref,model,detail,trim(p_data->>'feedback'),vip,d,h,n,trim(p_data->>'name'),tel,
    case when detail<>'' then 'Member' else 'Non-member' end,
    case when model<>'vip-switch' then price end,'Menunggu konfirmasi')
    on conflict(phone,room,play_date,start_hour) where status='Menunggu konfirmasi' do nothing returning * into b;
  if not found then return jsonb_build_object('error','duplicate'); end if;
  insert into atlas.booked_games(booking_id,game_id,title)
    select b.id,g.id,g.title from atlas.games g where g.active and (p_data->'games') ? g.id
    and ((model='vip-ps5' and g.ps5) or (model='vip-ps4' and g.ps4));
  if (select count(*) from atlas.booked_games where booking_id=b.id)<>jsonb_array_length(p_data->'games')
    then raise exception 'games'; end if;
  insert into atlas.activity(action,target) values('wa_request',b.code);
  return jsonb_build_object('code',b.code,'status',b.status);
end $$;

create function public.atlas_wa_request(p_data jsonb,p_address text) returns jsonb
language sql security invoker set search_path='' as $$ select atlas_api.wa_request($1,$2) $$;
revoke all on function public.atlas_wa_request(jsonb,text),atlas_api.wa_request(jsonb,text) from public,anon,authenticated;
grant execute on function public.atlas_wa_request(jsonb,text),atlas_api.wa_request(jsonb,text) to service_role;

create function atlas_api.wa_decide(p_code text,p_accept boolean,p_price int) returns void
language plpgsql security definer set search_path='' as $$
declare b atlas.bookings;
begin
  if public.atlas_role() is distinct from 'admin' or p_accept is null then raise insufficient_privilege; end if;
  select * into strict b from atlas.bookings where code=p_code and wa_id is not null for update;
  if b.status<>'Menunggu konfirmasi' then raise exception 'processed'; end if;
  if p_accept then
    if b.play_date+b.start_hour*interval '1 hour'<=timezone('Asia/Jakarta',now()) then raise exception 'past_slot'; end if;
    if b.wa_console='vip-switch' then
      if p_price is null or p_price not between 1 and 10000000 then raise exception 'price'; end if;
      b.total:=p_price;
    end if;
    insert into atlas.slots(room,play_date,slot,booking_id)
      select b.room,b.play_date,i,b.id from generate_series(b.start_hour,b.start_hour+b.duration-1) i;
  end if;
  update atlas.bookings set status=case when p_accept then 'Terkonfirmasi' else 'Ditolak' end,total=b.total where id=b.id;
  insert into atlas.activity(actor,action,target) values(auth.uid(),case when p_accept then 'wa_confirm' else 'wa_decline' end,b.code);
end $$;
create function public.atlas_wa_decide(p_code text,p_accept boolean,p_price int) returns void
language sql security invoker set search_path='' as $$ select atlas_api.wa_decide($1,$2,$3) $$;
revoke all on function public.atlas_wa_decide(text,boolean,int),atlas_api.wa_decide(text,boolean,int) from public,anon,authenticated;
grant execute on function public.atlas_wa_decide(text,boolean,int),atlas_api.wa_decide(text,boolean,int) to authenticated;

create or replace function atlas_api.atlas_staff_bookings() returns setof jsonb language plpgsql stable security definer set search_path=''
as $$ begin
  if public.atlas_role() is null then raise insufficient_privilege; end if;
  return query select atlas.snapshot(b)||jsonb_build_object('dpFile',b.proof_path,
    'roomId',coalesce(b.wa_console,'vip-'||lower(r.console)),'whatsapp',b.wa_id is not null,
    'memberDetail',b.member_detail,'feedback',b.feedback)
    from atlas.bookings b join atlas.rooms r using(room) order by b.created_at desc,b.id;
end $$;
