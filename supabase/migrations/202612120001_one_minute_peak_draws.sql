begin;
set local lock_timeout='5s';

-- Hold the policy table lock until commit so an entry cannot create a pool on the old cadence.
alter table dao_peak.policy alter column window_minutes set default 1;
do $$
begin
 if exists(select from dao_peak.policy where singleton and window_minutes<>1)
  and exists(select from dao_peak.pools where scheduled and not drawn and expires>clock_timestamp()) then
  raise exception 'Pending peak draws must finish before changing the schedule' using errcode='55000';
 end if;
end $$;
update dao_peak.policy set window_minutes=1 where singleton and window_minutes<>1;

create or replace function public.dao_enter_peak(mountain_id text) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); pol dao_peak.policy; prev dao_peak.applications; old_pool dao_peak.pools;
 ts timestamptz; boundary timestamptz; opening timestamptz; quota_day date; pool_id uuid; ballot uuid;
begin
 perform from public.profiles where id=uid for no key update;
 if not found or not exists(select from auth.identities where user_id=uid and provider='google') then raise exception 'Google player profile required'; end if;
 select * into strict pol from dao_peak.policy where enabled for share;
 ts:=clock_timestamp(); boundary:=dao_peak.next_draw(ts,pol.window_minutes); opening:=boundary-make_interval(mins=>pol.window_minutes);
 quota_day:=(boundary at time zone 'Asia/Taipei')::date;
 select * into prev from dao_peak.applications where player=uid;
 if found then
  select * into strict old_pool from dao_peak.pools where id=prev.pool for share;
  if not prev.cancelled and not old_pool.drawn and ts<old_pool.expires then
   if old_pool.mountain=mountain_id then return old_pool.id; end if;
   raise exception 'Already registered';
  end if;
 end if;
 if exists(select from dao_peak.seats where player=uid and active) then raise exception 'Already playing'; end if;
 if pol.personal_daily_limit>0 and (select count(*) from dao_peak.seats where player=uid and day=quota_day)>=pol.personal_daily_limit then raise exception 'Personal quota exhausted'; end if;
 if (select count(*) from dao_peak.matches where mountain=mountain_id and day=quota_day)>=10 then raise exception 'Peak full'; end if;
 -- Allow the draw worker to catch up without creating games for a closed Taipei quota day.
 insert into dao_peak.pools(mountain,day,opens,closes,draw_after,expires,scheduled)
 values(mountain_id,quota_day,opening,boundary,boundary,
  least(boundary+make_interval(mins=>greatest(5,pol.window_minutes)),(quota_day+1)::timestamp at time zone 'Asia/Taipei'),true)
 on conflict(mountain,opens) where scheduled do nothing;
 select id into strict pool_id from dao_peak.pools where mountain=mountain_id and opens=opening and scheduled and not drawn for share;
 if clock_timestamp()>=boundary then raise exception 'Registration window closed'; end if;
 ballot:=case when prev.window_start=opening then prev.ticket else gen_random_uuid() end;
 insert into dao_peak.entries values(pool_id,uid,ballot) on conflict do nothing;
 insert into dao_peak.applications values(uid,pool_id,opening,ballot,false) on conflict(player) do update
 set pool=excluded.pool,window_start=excluded.window_start,ticket=excluded.ticket,cancelled=false;
 return pool_id;
end $$;
commit;
