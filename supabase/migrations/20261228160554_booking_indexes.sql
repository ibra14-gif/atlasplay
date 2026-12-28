create index booked_games_game_id_idx on atlas.booked_games(game_id);
create index bookings_room_date_idx on atlas.bookings(room,play_date);
create index bookings_created_idx on atlas.bookings(created_at desc);
