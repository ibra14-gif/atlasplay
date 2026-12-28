-- Run on a fresh Supabase project. Private tables have no Data API grants.
create schema atlas;
revoke all on schema atlas from public, anon, authenticated;
alter default privileges in schema atlas revoke execute on functions from public;
create table atlas.staff (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','supervisor')),
  active boolean not null default true
);
create table atlas.rooms (
  room int primary key check(room between 7 and 13),
  console text not null check(console in ('PS5','PS4'))
);
insert into atlas.rooms values (7,'PS5'),(8,'PS4'),(9,'PS4'),(10,'PS4'),(11,'PS4'),(12,'PS4'),(13,'PS5');
create table atlas.rates (
  console text not null, duration int not null check(duration between 1 and 3),
  price int not null check(price>0), primary key(console,duration)
);
insert into atlas.rates values ('PS5',1,21000),('PS5',2,40000),('PS5',3,60000),
  ('PS4',1,16000),('PS4',2,30000),('PS4',3,45000);
create table atlas.games (
  id text primary key default gen_random_uuid()::text,
  title text not null check(length(trim(title)) between 1 and 90),
  genre text not null check(length(genre) between 1 and 48),
  img text not null default '' check(length(img)<=1000 and (img='' or img like 'https://%' or img='assets/gtavi-cover.jpg')),
  ps4 boolean not null, ps5 boolean not null, active boolean not null default true,
  check(ps4 or ps5)
);
create unique index games_live_title on atlas.games(lower(trim(title))) where active;
insert into atlas.games(id,title,genre,img,ps4,ps5) values
  ('spiderman2','Marvel''s Spider-Man 2','Aksi','https://cdn.awsli.com.br/600x1000/2293/2293972/produto/401982071/398f3ee953734017b5480369662a9725-3q0yvg9kwh.png',false,true),
  ('gtavi','Grand Theft Auto VI','Aksi','assets/gtavi-cover.jpg',false,true),
  ('gow','God of War Ragnarök','Aksi','https://nsgames.org/wp-content/uploads/2024/11/God-of-War-Rangarok-PS5.jpg',true,true),
  ('elden','Elden Ring','Aksi','https://ploen.social/media_proxy/111629472737437455/original',true,true),
  ('yotei','Ghost of Yōtei','Aksi','https://storegamesuruguay.com/files/images/thumbs/productos_300x400_1737672379-ghost-of-ytei-ps5-pre-orden-0.webp',false,true),
  ('fc26','EA Sports FC 26','Olahraga','https://i.otto.de/i/otto/442342a0-1ad7-4d1b-9a6f-d50062a733cd?$responsive_ft2$',true,true),
  ('fc25','EA Sports FC 25','Olahraga','https://www.levelupstore.co.ke/wp-content/uploads/2024/09/FC-25-PS5.jpg',true,true),
  ('tekken8','Tekken 8','Fighting','https://images.igdb.com/igdb/image/upload/t_1080p/co7lbb.jpg',false,true),
  ('gt7','Gran Turismo 7','Balap','https://zozila.com/wp-content/uploads/2021/11/e9c1ae8a839f2dc2b21f0f977d69ee08-gt-7-ps5.jpg',true,true),
  ('wukong','Black Myth: Wukong','Aksi','https://d22fxaf9t8d39k.cloudfront.net/b675099f500e3684f4524c47fc7cef48a646f3edf416c85e24908c695cc6a18c911.png',false,true),
  ('helldivers2','Helldivers 2','Aksi','https://http2.mlstatic.com/D_Q_NP_2X_999501-MLU73958473565_012024-V-helldivers-2-ps5.webp',false,true),
  ('astrobot','Astro Bot','Platform','https://acdn-us.mitiendanube.com/stores/002/010/293/products/4-15880a812a9d858efd17406724982158-1024-1024.webp',false,true);

create table atlas.bookings (
  id uuid primary key default gen_random_uuid(),
  code text unique not null default 'AT-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
  guest_token uuid unique not null default gen_random_uuid(),
  room int not null references atlas.rooms, play_date date not null,
  start_hour int not null check(start_hour between 9 and 25),
  duration int not null check(duration between 1 and 3), check(start_hour+duration <=26),
  customer text not null check(length(trim(customer)) between 2 and 100),
  phone text not null check(phone ~ '^(0|[+]?62)8[0-9]{7,13}$'),
  member text not null check(member in ('Member','Non-member')),
  total int not null check(total>0),
  status text not null default 'Terkonfirmasi' check(status in ('Terkonfirmasi','Berlangsung','Dibatalkan','Dilepas','Selesai')),
  cancel_by text check(cancel_by in ('Admin','Pelanggan')),
  dp_status text not null default '-' check(dp_status in ('-','Menunggu Verifikasi','Terverifikasi','Ditolak')),
  proof_path text unique,
  created_at timestamptz not null default now()
);
-- An overnight booking stays attached to the day the venue opened.
create table atlas.slots (
  room int not null references atlas.rooms, play_date date not null,
  slot int not null check(slot between 9 and 25),
  booking_id uuid not null references atlas.bookings on delete cascade,
  primary key(room,play_date,slot)
);
create index slots_booking on atlas.slots(booking_id);
create index slots_date on atlas.slots(play_date);
create table atlas.booked_games (
  booking_id uuid references atlas.bookings on delete cascade,
  game_id text references atlas.games, title text not null,
  primary key(booking_id,game_id)
);
create table atlas.activity (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  actor uuid, action text not null, target text not null
);
do $$
declare t text;
begin
  foreach t in array array['staff','rooms','rates','games','bookings','slots','booked_games','activity'] loop
    execute format('alter table atlas.%I enable row level security',t);
    execute format('revoke all on atlas.%I from public, anon, authenticated',t);
  end loop;
end $$;

create function public.atlas_role() returns text language sql stable security definer set search_path=''
as $$ select role from atlas.staff where id=auth.uid() and active $$;

create function public.atlas_catalog() returns jsonb language sql stable security definer set search_path=''
as $$ select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'genre',genre,'img',img,
  'console',concat_ws(', ',case when ps5 then 'PS5' end,case when ps4 then 'PS4' end),
  'rooms',array_remove(array[case when ps5 then 'vip-ps5' end,case when ps4 then 'vip-ps4' end],null)
) order by title),'[]'::jsonb) from atlas.games where active $$;

create function public.atlas_schedule(p_date date) returns table(room int,hour int)
language sql stable security definer set search_path=''
as $$ select s.room,s.slot from atlas.slots s where s.play_date=p_date order by 1,2 $$;

create function public.atlas_game(p_id text, p_data jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare result text;
begin
  if public.atlas_role() is distinct from 'supervisor' then raise insufficient_privilege; end if;
  if p_id is null then
    insert into atlas.games(title,genre,img,ps4,ps5)
    values(trim(p_data->>'title'),p_data->>'genre',coalesce(p_data->>'img',''),
      p_data->'rooms' ? 'vip-ps4',p_data->'rooms' ? 'vip-ps5') returning id into result;
  else
    update atlas.games set active=false where id=p_id and active returning id into strict result;
  end if;
  insert into atlas.activity(actor,action,target) values(auth.uid(),case when p_id is null then 'add_game' else 'remove_game' end,result);
  return result;
end $$;

create function atlas.snapshot(b atlas.bookings) returns jsonb language sql stable set search_path=''
as $$
  select jsonb_build_object('code',b.code,'vipRoom',b.room,'roomId','vip-'||lower(r.console),
    'date',b.play_date,'start',b.start_hour,'duration',b.duration,'name',b.customer,'phone',b.phone,
    'member',b.member,'status',b.status,'total',b.total,'dp',b.dp_status<>'-','dpStatus',b.dp_status,
    'cancelBy',b.cancel_by,'createdAt',floor(extract(epoch from b.created_at)*1000),
    'games',coalesce((select jsonb_agg(game_id order by game_id) from atlas.booked_games where booking_id=b.id),'[]'),
    'gameTitles',coalesce((select jsonb_agg(title order by game_id) from atlas.booked_games where booking_id=b.id),'[]'))
  from atlas.rooms r where r.room=b.room
$$;
create function public.atlas_staff_bookings() returns setof jsonb language plpgsql stable security definer set search_path=''
as $$ begin
  if public.atlas_role() is null then raise insufficient_privilege; end if;
  return query select atlas.snapshot(b)||jsonb_build_object('dpFile',b.proof_path)
    from atlas.bookings b order by created_at desc;
end $$;

-- Only a trusted server may submit new reservations. No browser service key.
create function public.atlas_reserve(p_data jsonb,p_proof text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  b atlas.bookings; model text; price int; game text; selected_game atlas.games;
  d date := (p_data->>'date')::date; h int := (p_data->>'start')::int;
  n int := (p_data->>'duration')::int; vip int := (p_data->>'vipRoom')::int;
begin
  if (d+h*interval '1 hour') <= timezone('Asia/Jakarta',now()) then raise exception 'past_slot'; end if;
  select r.console,t.price into strict model,price from atlas.rooms r join atlas.rates t using(console)
    where r.room=vip and t.duration=n;
  if p_proof is not null and p_proof !~ '^[a-f0-9-]{36}[.](jpg|png)$' then raise exception 'invalid_proof'; end if;
  insert into atlas.bookings(room,play_date,start_hour,duration,customer,phone,member,total,proof_path,dp_status)
  values(vip,d,h,n,trim(p_data->>'name'),p_data->>'phone',coalesce(p_data->>'member','Non-member'),price,p_proof,
    case when p_proof is null then '-' else 'Menunggu Verifikasi' end) returning * into b;
  insert into atlas.slots(room,play_date,slot,booking_id) select vip,d,i,b.id from generate_series(h,h+n-1) i;
  for game in select distinct jsonb_array_elements_text(p_data->'games') order by 1 loop
    select * into strict selected_game from atlas.games where id=game and active
       and (case model when 'PS5' then ps5 else ps4 end) for share;
    insert into atlas.booked_games values(b.id,game,selected_game.title);
  end loop;
  insert into atlas.activity(action,target) values('reserve',b.code);
  return atlas.snapshot(b)||jsonb_build_object('token',b.guest_token);
end $$;

create function public.atlas_guest(p_token uuid,p_cancel boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b atlas.bookings;
begin
  select * into strict b from atlas.bookings where guest_token=p_token for update;
  if p_cancel then
    if b.status<>'Terkonfirmasi' or b.cancel_by is not null or
       b.play_date+b.start_hour*interval '1 hour' <= timezone('Asia/Jakarta',now())+interval '1 hour'
       then raise exception 'cannot_cancel'; end if;
    if b.dp_status='Terverifikasi' then b.cancel_by:='Pelanggan'; else b.status:='Dibatalkan'; end if;
    update atlas.bookings set status=b.status,cancel_by=b.cancel_by where id=b.id;
    if b.status='Dibatalkan' then delete from atlas.slots where booking_id=b.id; end if;
    insert into atlas.activity(action,target) values('guest_cancel',b.code);
  end if;
  return atlas.snapshot(b)-'phone';
end $$;

create function public.atlas_action(p_code text,p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b atlas.bookings; actor_role text:=public.atlas_role();
begin
  if actor_role is null then raise insufficient_privilege; end if;
  select * into strict b from atlas.bookings where code=p_code for update;
  if b.cancel_by is not null then
    if actor_role<>'supervisor' or p_action is null or p_action not in ('approve','deny') then raise insufficient_privilege; end if;
    if p_action='approve' then b.status:='Dibatalkan'; end if;
    b.cancel_by:=null;
  elsif actor_role<>'admin' then raise insufficient_privilege;
  elsif b.status='Berlangsung' and p_action='finish' then b.status:='Selesai';
  elsif b.status='Terkonfirmasi' then
    case
      when p_action='start' and b.dp_status in ('-','Terverifikasi') then b.status:='Berlangsung';
      when p_action='verify' and b.dp_status in ('Menunggu Verifikasi','Ditolak') then b.dp_status:='Terverifikasi';
      when p_action='reject' and b.dp_status='Menunggu Verifikasi' then b.dp_status:='Ditolak';
      when p_action='release' and b.dp_status<>'Terverifikasi' then b.status:='Dilepas';
      when p_action='cancel' and b.dp_status='Terverifikasi' then b.cancel_by:='Admin';
      when p_action='cancel' then b.status:='Dibatalkan';
      else raise exception 'invalid_transition';
    end case;
  else raise exception 'invalid_transition'; end if;
  update atlas.bookings set status=b.status,dp_status=b.dp_status,cancel_by=b.cancel_by where id=b.id;
  if b.status in ('Dilepas','Dibatalkan','Selesai') then delete from atlas.slots where booking_id=b.id; end if;
  insert into atlas.activity(actor,action,target) values(auth.uid(),p_action,b.code);
  return atlas.snapshot(b);
end $$;

revoke all on function public.atlas_reserve(jsonb,text),public.atlas_guest(uuid,boolean),
  public.atlas_schedule(date), public.atlas_catalog(),public.atlas_staff_bookings(),public.atlas_action(text,text),
  public.atlas_role(),public.atlas_game(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.atlas_catalog(), public.atlas_schedule(date),public.atlas_guest(uuid,boolean) to anon,authenticated;
grant execute on function public.atlas_role(),public.atlas_staff_bookings(),public.atlas_action(text,text),public.atlas_game(text,jsonb) to authenticated;
grant execute on function public.atlas_reserve(jsonb,text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('atlas-proofs','atlas-proofs',false,5242880,array['image/jpeg','image/png']);
create policy atlas_staff_proofs on storage.objects for select to authenticated
using (bucket_id='atlas-proofs' and (select public.atlas_role()) in ('supervisor','admin'));
