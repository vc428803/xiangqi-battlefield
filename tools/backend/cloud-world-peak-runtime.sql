-- Provision only the dedicated cloud game role. Registration stays disabled here.
begin;
set local lock_timeout='5s';
do $release$
declare target text := current_setting('dao.release_project',true);
begin
 if target is null or target !~ '^[a-z0-9]{20}$' or target='lqdnhtnndsmwwsldbmnn'
  or (select count(*) from dao_game.private_cloud_release)<>1
  or not exists(select from dao_game.private_cloud_release where project_ref=target)
  or to_regnamespace('dao_acceptance') is not null
  or exists(select from dao_peak.policy where enabled) then
  raise exception 'Expected a dedicated cloud playtest database with mountain registration closed';
 end if;
end
$release$;
do $ready$
begin
 if (dao_world.population()->>'total')::int is distinct from 5000
  or to_regprocedure('public.dao_my_peak_draw_totals(text)') is null
  or not exists(select from pg_trigger where tgrelid='dao_peak.matches'::regclass
   and tgname='peak_victory_stones' and tgenabled in ('O','A'))
 then raise exception 'World roster, participation or peak rewards are missing'; end if;
end
$ready$;

grant usage on schema dao_peak to dao_cloud_runtime;
alter function dao_peak.finish(uuid,uuid) security definer;
revoke all on function dao_peak.draw(uuid),dao_peak.finish(uuid,uuid) from public,anon,authenticated;
grant execute on function dao_peak.draw(uuid),dao_peak.finish(uuid,uuid) to dao_cloud_runtime;

grant select on dao_peak.policy,dao_peak.pools,dao_peak.matches,dao_peak.actions,dao_peak.seats to dao_cloud_runtime;
grant update(drawn) on dao_peak.pools to dao_cloud_runtime;
grant update(state,deadline,ended_at,end_reason) on dao_peak.matches to dao_cloud_runtime;
grant insert on dao_peak.actions to dao_cloud_runtime;
drop policy if exists game_read_policy on dao_peak.policy;
drop policy if exists game_read_pools on dao_peak.pools;
drop policy if exists game_close_pool on dao_peak.pools;
drop policy if exists game_read_matches on dao_peak.matches;
drop policy if exists game_lock_match on dao_peak.matches;
drop policy if exists game_read_seats on dao_peak.seats;
drop policy if exists game_read_actions on dao_peak.actions;
drop policy if exists game_append_action on dao_peak.actions;
create policy game_read_policy on dao_peak.policy for select to dao_cloud_runtime using(true);
create policy game_read_pools on dao_peak.pools for select to dao_cloud_runtime using(true);
create policy game_close_pool on dao_peak.pools for update to dao_cloud_runtime using(not drawn) with check(drawn);
create policy game_read_matches on dao_peak.matches for select to dao_cloud_runtime using(true);
-- The engine also locks finished rows to recognise a retried final action.
create policy game_lock_match on dao_peak.matches for update to dao_cloud_runtime using(true) with check(not finished);
create policy game_read_seats on dao_peak.seats for select to dao_cloud_runtime using(true);
create policy game_read_actions on dao_peak.actions for select to dao_cloud_runtime using(true);
create policy game_append_action on dao_peak.actions for insert to dao_cloud_runtime
 with check(exists(select from dao_peak.matches m where m.id=match_id and not m.finished));

-- Only the same-origin server can call this bridge. It passes the identity
-- from a verified Google session, never a player ID supplied by the client.
create or replace function dao_game.cloud_peak_operation(player uuid, operation text, mountain text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; selected dao_peak.matches;
begin
 if player is not null and not dao_world.confirmed_player(player) then
  raise exception 'Verified Google account required' using errcode='42501';
 end if;
 perform set_config('request.jwt.claim.sub',coalesce(player::text,''),true);
 case operation
  when 'enter' then
   if player is null or not dao_world.require_host(player) then
    raise exception 'A current incarnation is required' using errcode='42501';
   end if;
   return to_jsonb(public.dao_enter_peak(mountain));
  when 'cancel' then
   if player is null then raise exception 'Verified Google account required' using errcode='42501'; end if;
   perform public.dao_cancel_peak(mountain);
   return 'null'::jsonb;
  when 'status' then
   result:=public.dao_peak_status(mountain);
   if player is null then return result; end if;
   result:=result||jsonb_build_object('drawTotals',public.dao_my_peak_draw_totals(mountain));
   if result->>'status'='selected' then
    select * into strict selected from dao_peak.matches
    where id=(result->>'matchId')::uuid and player in(red,black) and dao_peak.matches.mountain=$3;
    if selected.finished then return result||jsonb_build_object('status','finished'); end if;
    if selected.deadline is not null then
     result:=result||jsonb_build_object('turn',jsonb_build_object(
      'seat',case when selected.red=player then 'red' else 'black' end,
      'active',coalesce(selected.state->>'side','red'),'deadline',selected.deadline));
    end if;
   end if;
   return result;
  else raise exception 'Invalid peak operation';
 end case;
end
$$;

create or replace function dao_game.cloud_waiting_peaks() returns jsonb
language sql stable security definer set search_path='' as $$
 with cfg as (
  select enabled,personal_daily_limit,window_minutes,statement_timestamp() as now,
   dao_peak.next_draw(statement_timestamp(),window_minutes) as boundary from dao_peak.policy
 ), open_pools as materialized (
  select p.id,p.mountain,p.day,p.draw_after,cfg.personal_daily_limit,q.used
  from cfg join dao_peak.pools p on p.draw_after=cfg.boundary
  join public.territories t on t.mountain_id=p.mountain and t.territory_type='RESOURCE_ZONE'
  cross join lateral (select count(*)::int as used from dao_peak.matches m where m.mountain=p.mountain and m.day=p.day) q
  where cfg.enabled and p.scheduled and not p.drawn
   and p.opens=cfg.boundary-make_interval(mins=>cfg.window_minutes) and p.opens<=cfg.now
   and p.closes=cfg.boundary and cfg.now<p.closes
   and q.used<10
 ), counts as (
  select p.mountain,p.draw_after,(10-p.used) as remaining,count(*)::int as participants
  from open_pools p join dao_peak.entries e on e.pool=p.id
  join dao_peak.applications a on a.player=e.player and a.pool=p.id and not a.cancelled
  where not exists(select from dao_peak.seats s where s.player=e.player and s.active)
   and exists(select from auth.identities i where i.user_id=e.player and i.provider='google')
   and (p.personal_daily_limit=0 or (select count(*) from dao_peak.seats s where s.player=e.player and s.day=p.day)<p.personal_daily_limit)
   and exists(select from dao_world.incarnations h where h.account=e.player and h.ended_at is null and h.expires_at>p.draw_after)
  group by p.mountain,p.draw_after,p.used
 )
 select jsonb_build_object('enabled',cfg.enabled,'nextDraw',cfg.boundary,
  'peaks',coalesce((select jsonb_agg(jsonb_build_object('mountainId',mountain,'participants',participants,
   'remaining',remaining) order by draw_after,case when participants=1 then 0 else 1 end,participants desc,mountain) from counts),'[]'::jsonb))
 from cfg
$$;

-- Keep requests in the rate-limited HTTP adapter instead of a parallel public RPC.
revoke all on function public.dao_enter_peak(text),public.dao_cancel_peak(text),public.dao_peak_status(text),
 public.dao_my_peak_draw_totals(text),public.dao_my_peak_match()
 from public,anon,authenticated;
revoke all on function dao_game.cloud_waiting_peaks(),dao_game.cloud_peak_operation(uuid,text,text)
 from public,anon,authenticated;
grant execute on function dao_game.cloud_waiting_peaks(),dao_game.cloud_peak_operation(uuid,text,text)
 to dao_cloud_runtime;

create or replace view dao_game.cloud_own_results with (security_barrier=true) as
 select * from dao_game.player_results where player=(select auth.uid());
commit;
