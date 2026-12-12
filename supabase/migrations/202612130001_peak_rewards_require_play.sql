begin;
set local lock_timeout = '5s';

-- Both seats must have played. A terminal action also advances the sequence,
-- so eligibility needs the actual moves saved by the authoritative engine.
create or replace function dao_peak.has_reward_play(game uuid,red uuid,black uuid,reason text)
returns boolean language plpgsql stable set search_path='' as $$
declare minimum int := case reason when 'general-captured' then 1 when 'resignation' then 4 when 'timeout' then 4 end;
begin
 if minimum is null or red is null or black is null or red=black then return false; end if;
 return not exists (
  select from (values(red),(black)) seat(player)
  where (select count(*) from (
   select from dao_peak.actions a
   where a.match_id=game and a.player=seat.player
    and a.entry->>'kind'='MOVE' and jsonb_typeof(a.entry->'move')='object'
   limit minimum
  ) actual_moves)<minimum
 );
end $$;

revoke all on function dao_peak.has_reward_play(uuid,uuid,uuid,text) from public,anon,authenticated;

create or replace trigger peak_victory_stones after update of finished on dao_peak.matches
 for each row when (not old.finished and new.finished and dao_peak.has_reward_play(new.id,new.red,new.black,new.end_reason))
 execute function dao_game.credit_match_victory();

-- World incarnation is optional in a fresh database. Apply the same gate to
-- an existing local/cloud trigger without recreating the incarnation schema.
do $$begin
 if to_regprocedure('dao_world.renew_after_peak_result()') is not null then
  create or replace trigger world_peak_result after update of finished on dao_peak.matches
   for each row when (not old.finished and new.finished and dao_peak.has_reward_play(new.id,new.red,new.black,new.end_reason))
   execute function dao_world.renew_after_peak_result();
 end if;
end $$;

commit;
