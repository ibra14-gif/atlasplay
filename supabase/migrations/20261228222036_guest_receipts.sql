alter table atlas.bookings drop constraint wa_price,
  add constraint wa_price check(total is not null or
    (wa_console is not distinct from 'vip-switch' and status in ('Menunggu konfirmasi','Ditolak','Dibatalkan')));

-- The private lookup key is returned only to the original request, never to the staff list.
create function atlas_api.wa_receipt(p_data jsonb,p_address text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; b atlas.bookings;
begin
  result:=atlas_api.wa_request(p_data,p_address);
  if not (result ? 'code') then return result; end if;
  select * into strict b from atlas.bookings
    where code=result->>'code' and wa_id=(p_data->>'requestId')::uuid
      and phone=regexp_replace(p_data->>'phone','^[+]?62','0');
  return result||jsonb_build_object('token',b.guest_token,'status',atlas.snapshot(b)->>'status');
end $$;
revoke all on function atlas_api.wa_receipt(jsonb,text) from public,anon,authenticated;
grant execute on function atlas_api.wa_receipt(jsonb,text) to service_role;
create or replace function public.atlas_wa_request(p_data jsonb,p_address text) returns jsonb
language sql security invoker set search_path='' as $$ select atlas_api.wa_receipt($1,$2) $$;

-- Use the same console and effective queue status for customers and staff.
create or replace function atlas.snapshot(b atlas.bookings) returns jsonb language sql stable set search_path=''
as $$
  select jsonb_build_object('code',b.code,'vipRoom',b.room,'roomId',coalesce(b.wa_console,'vip-'||lower(r.console)),
    'date',b.play_date,'start',b.start_hour,'duration',b.duration,'name',b.customer,'phone',b.phone,
    'member',b.member,'status',case when b.status='Menunggu konfirmasi' and b.play_date+b.start_hour*interval '1 hour'<=timezone('Asia/Jakarta',now()) then 'Kedaluwarsa' else b.status end,'total',b.total,'dp',b.dp_status<>'-','dpStatus',b.dp_status,
    'cancelBy',b.cancel_by,'createdAt',floor(extract(epoch from b.created_at)*1000),
    'games',coalesce((select jsonb_agg(game_id order by game_id) from atlas.booked_games where booking_id=b.id),'[]'),
    'gameTitles',coalesce((select jsonb_agg(title order by game_id) from atlas.booked_games where booking_id=b.id),'[]'))
  from atlas.rooms r where r.room=b.room
$$;
-- A stale "withdraw" button must never cancel an already confirmed booking.
create function atlas_api.withdraw(p_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b atlas.bookings;
begin
  update atlas.bookings set status='Dibatalkan'
    where guest_token=p_token and status='Menunggu konfirmasi' and wa_id is not null
      and play_date+start_hour*interval '1 hour'>timezone('Asia/Jakarta',now())
    returning * into strict b;
  insert into atlas.activity(action,target) values('withdraw_request',b.code);
  return atlas.snapshot(b)-'phone';
end $$;
create function public.atlas_withdraw(p_token uuid) returns jsonb
language sql security invoker set search_path='' as $$ select atlas_api.withdraw($1) $$;
revoke all on function public.atlas_withdraw(uuid),atlas_api.withdraw(uuid) from public,anon,authenticated;
grant execute on function public.atlas_withdraw(uuid),atlas_api.withdraw(uuid) to anon,authenticated;
