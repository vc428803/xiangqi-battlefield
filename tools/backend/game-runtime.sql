-- Local unified database only. The provisioning tool owns the transaction.
create role dao_game_runtime login noinherit nosuperuser nocreatedb nocreaterole
 noreplication nobypassrls connection limit 12;
grant anon, authenticated to dao_game_runtime with inherit false, set true;
grant connect on database dao_peak_test to dao_game_runtime;
grant usage on schema dao_game, dao_peak, dao_acceptance, auth to dao_game_runtime;

-- Only the already validated operator routines may draw, finish a game,
-- or mirror the profile supplied by the verified Google identity.
alter function dao_peak.draw(uuid) security definer;
alter function dao_peak.finish(uuid,uuid) security definer;
alter function dao_acceptance.mirror_verified_player(uuid,text) security definer;
revoke all on function dao_peak.draw(uuid),dao_peak.finish(uuid,uuid),
 dao_acceptance.mirror_verified_player(uuid,text) from public,anon,authenticated;
grant execute on function dao_peak.draw(uuid),dao_peak.finish(uuid,uuid),
 dao_acceptance.mirror_verified_player(uuid,text) to dao_game_runtime;

create function dao_acceptance.runtime_directory() returns text language sql stable
 security definer set search_path='' as $$select pg_catalog.current_setting('data_directory')$$;
revoke all on function dao_acceptance.runtime_directory() from public;
grant execute on function dao_acceptance.runtime_directory() to dao_game_runtime;

grant select on dao_game.private_rooms, dao_game.private_seats,
 dao_game.private_names, dao_game.private_actions to dao_game_runtime;
grant insert(code,quick,phase),update(phase,state,deadline,started_at) on dao_game.private_rooms to dao_game_runtime;
grant insert,update(active) on dao_game.private_seats to dao_game_runtime;
grant insert,update(name) on dao_game.private_names to dao_game_runtime;
grant insert on dao_game.private_actions to dao_game_runtime;

grant select on dao_peak.policy,dao_peak.pools,dao_peak.matches,dao_peak.actions,dao_peak.seats to dao_game_runtime;
grant update(drawn) on dao_peak.pools to dao_game_runtime;
grant update(state,deadline,ended_at,end_reason) on dao_peak.matches to dao_game_runtime;
grant insert on dao_peak.actions to dao_game_runtime;
create policy game_read_policy on dao_peak.policy for select to dao_game_runtime using(true);
create policy game_read_pools on dao_peak.pools for select to dao_game_runtime using(true);
create policy game_close_pool on dao_peak.pools for update to dao_game_runtime using(not drawn) with check(drawn);
create policy game_read_matches on dao_peak.matches for select to dao_game_runtime using(true);
-- The engine also locks finished rows to recognise a retried final action.
create policy game_lock_match on dao_peak.matches for update to dao_game_runtime using(true) with check(not finished);
create policy game_read_seats on dao_peak.seats for select to dao_game_runtime using(true);
create policy game_read_actions on dao_peak.actions for select to dao_game_runtime using(true);
create policy game_append_action on dao_peak.actions for insert to dao_game_runtime
 with check(exists(select from dao_peak.matches m where m.id=match_id and not m.finished));

create view dao_acceptance.own_results with (security_barrier=true) as
 select * from dao_game.player_results where player=(select auth.uid());
grant select on dao_acceptance.own_results to dao_game_runtime;
grant select on dao_game.stone_wallets,dao_game.stone_rewards to dao_game_runtime;
create policy game_read_wallet on dao_game.stone_wallets for select to dao_game_runtime using(player=(select auth.uid()));
create policy game_read_receipts on dao_game.stone_rewards for select to dao_game_runtime using(player=(select auth.uid()));
