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

-- Mark the pool as processed even when it yields no valid applications.
create table if not exists dao_world.peak_draw_recordings(
 pool uuid primary key references dao_peak.pools(id),
 drawn_at timestamptz not null
);

-- Keep the result of each processed application after the temporary entries are cleaned up.
create table if not exists dao_world.peak_draw_results(
 pool uuid not null references dao_world.peak_draw_recordings(pool),
 account uuid not null references dao_world.accounts(id),
 selected_at timestamptz,
 primary key(pool,account)
);

-- The world map reads only one indexed row. Retain per-pool results for later analysis.
create table if not exists dao_world.peak_draw_totals(
 account uuid not null references dao_world.accounts(id),
 mountain text not null references public.territories(mountain_id),
 valid_entries int not null,
 not_selected int not null,
 last_selected_at timestamptz,
 primary key(account,mountain),
 check(valid_entries>0 and not_selected between 0 and valid_entries)
);
alter table dao_world.policy add column if not exists peak_priority_misses int not null default 3
 check(peak_priority_misses between 1 and 100);

-- Restore consecutive counts from the existing per-pool records on the first upgrade.
do $$begin
 if not exists(select from pg_attribute where attrelid='dao_world.peak_draw_totals'::regclass
  and attname='consecutive_misses' and not attisdropped) then
  alter table dao_world.peak_draw_totals add column consecutive_misses int not null default 0
   check(consecutive_misses between 0 and not_selected);
  with history as (
   select r.account,p.mountain,count(r.selected_at) over(
    partition by r.account,p.mountain order by d.drawn_at desc,d.pool desc rows unbounded preceding
   ) as later_seats
   from dao_world.peak_draw_results r join dao_world.peak_draw_recordings d using(pool)
   join dao_peak.pools p on p.id=d.pool
  ), streaks as (
   select account,mountain,count(*)::int as misses from history where later_seats=0 group by account,mountain
  )
  update dao_world.peak_draw_totals t set consecutive_misses=s.misses
   from streaks s where t.account=s.account and t.mountain=s.mountain;
 end if;
end$$;

-- Called only after a successful draw, inside the transaction that formed the seats.
create or replace function dao_world.record_peak_draw(pool_id uuid) returns void
language sql volatile security definer set search_path='' as $$
 with draw as (
  insert into dao_world.peak_draw_recordings(pool,drawn_at)
  select p.id,statement_timestamp() from dao_peak.pools p where p.id=pool_id and p.scheduled and p.drawn
  on conflict(pool) do nothing returning pool
 ), recorded as (
  insert into dao_world.peak_draw_results(pool,account,selected_at)
  select p.id,e.player,m.started_at
  from draw d join dao_peak.pools p on p.id=d.pool
  join dao_peak.entries e on e.pool=p.id
  join dao_world.accounts a on a.id=e.player
  join dao_peak.policy policy on policy.singleton
  left join dao_peak.seats s on s.pool=p.id and s.player=e.player
  left join dao_peak.matches m on m.id=s.match_id
  where s.match_id is not null or (
    exists(select from auth.identities identity where identity.user_id=e.player and identity.provider='google')
    and
    not exists(select from dao_peak.seats other where other.player=e.player and other.active)
    and (policy.personal_daily_limit=0 or (select count(*) from dao_peak.seats daily
      where daily.player=e.player and daily.day=p.day)<policy.personal_daily_limit)
  )
  returning account,selected_at
 )
 insert into dao_world.peak_draw_totals as totals(account,mountain,valid_entries,not_selected,last_selected_at,consecutive_misses)
 select r.account,p.mountain,1,(r.selected_at is null)::int,r.selected_at,(r.selected_at is null)::int
 from recorded r cross join dao_peak.pools p where p.id=pool_id
 order by r.account
 on conflict(account,mountain) do update set
  valid_entries=totals.valid_entries+excluded.valid_entries,
  not_selected=totals.not_selected+excluded.not_selected,
  consecutive_misses=case when excluded.last_selected_at is null then totals.consecutive_misses+1 else 0 end,
  last_selected_at=greatest(totals.last_selected_at,excluded.last_selected_at)
$$;

-- Extend the existing draw in the dedicated cloud playtest. One reserved seat is
-- included in the existing cap and the rest use the original ticket ordering.
create or replace function dao_peak.draw(pool_id uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare p dao_peak.pools; lim integer; used integer; picked uuid[]; n integer; slot_no integer;
 threshold integer; game uuid; reserved_player uuid; red_player uuid; black_player uuid;
begin
 select * into strict p from dao_peak.pools where id=pool_id for update;
 if p.drawn then return (select count(*) from dao_peak.matches where pool=p.id); end if;
 select personal_daily_limit into strict lim from dao_peak.policy where enabled for share;
 select peak_priority_misses into strict threshold from dao_world.policy;
 if clock_timestamp()<p.draw_after or clock_timestamp()>=p.expires then raise exception 'Outside draw window'; end if;
 insert into dao_peak.days values(p.mountain,p.day) on conflict do nothing;
 perform from dao_peak.days where mountain=p.mountain and day=p.day for update;
 if clock_timestamp()>=p.expires then raise exception 'Draw expired'; end if;
 select count(*) into used from dao_peak.matches where mountain=p.mountain and day=p.day;

 if used<10 then
  with eligible as not materialized (
   select e.player,e.ticket from dao_peak.entries e
   where e.pool=p.id and not exists(select from dao_peak.seats s where s.player=e.player and s.active)
    and exists(select from auth.identities i where i.user_id=e.player and i.provider='google')
    and (lim=0 or (select count(*) from dao_peak.seats s where s.player=e.player and s.day=p.day)<lim)
  ), priority as materialized (
   select e.player,e.ticket from eligible e
   join dao_world.peak_draw_totals t on t.account=e.player and t.mountain=p.mountain
   join public.profiles pf on pf.id=e.player
   where p.scheduled and t.consecutive_misses>=threshold
   order by t.consecutive_misses desc,e.ticket,e.player limit 1 for no key update of pf skip locked
  ), regular as (
   select e.player,e.ticket from eligible e join public.profiles pf on pf.id=e.player
   where not exists(select from priority pr where pr.player=e.player)
   order by e.ticket,e.player limit (10-used)*2-(select count(*) from priority) for no key update of pf skip locked
  )
  select array_agg(s.player order by s.reserved desc,s.ticket,s.player),
   (array_agg(s.player) filter(where s.reserved))[1] into picked,reserved_player
  from (select *,true reserved from priority union all select *,false from regular) s;

  -- Recheck with a fresh snapshot after locking candidates, as in the original draw.
  select array_agg(x order by ord) into picked from unnest(picked) with ordinality u(x,ord)
  where not exists(select from dao_peak.seats s where s.player=x and s.active)
   and (lim=0 or (select count(*) from dao_peak.seats s where s.player=x and s.day=p.day)<lim);
 end if;
 n:=coalesce(cardinality(picked),0)/2;
 for i in 1..n loop
  slot_no:=used+i;
  red_player:=picked[2*i-1];
  black_player:=picked[2*i];
  -- The reserved place determines participation, never the right to move first.
  if red_player=reserved_player and random()<0.5 then
   red_player:=picked[2*i];
   black_player:=picked[2*i-1];
  end if;
  insert into dao_peak.matches(pool,mountain,day,slot,red,black)
   values(p.id,p.mountain,p.day,slot_no,red_player,black_player) returning id into game;
  insert into dao_peak.seats(match_id,pool,player,day)
   values(game,p.id,red_player,p.day),(game,p.id,black_player,p.day);
 end loop;
 update dao_peak.pools set drawn=true where id=p.id;
 perform dao_world.record_peak_draw(p.id);
 return n;
end$$;

create or replace function public.dao_my_peak_draw_totals(mountain_id text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('validEntries',coalesce(t.valid_entries,0),
  'notSelected',coalesce(t.not_selected,0),'lastSelectedAt',t.last_selected_at,
  'consecutiveNotSelected',coalesce(t.consecutive_misses,0),'priorityAfter',policy.peak_priority_misses)
 from (select auth.uid() id) viewer
 cross join dao_world.policy policy
 left join dao_world.peak_draw_totals t on t.account=viewer.id and t.mountain=mountain_id
 where viewer.id is not null
$$;

revoke all on dao_world.peak_draw_totals,dao_world.peak_draw_recordings,dao_world.peak_draw_results
 from public,anon,authenticated,dao_cloud_runtime;
revoke all on function dao_world.record_peak_draw(uuid) from public,anon,authenticated,dao_cloud_runtime;
revoke all on function public.dao_my_peak_draw_totals(text) from public,anon,authenticated,dao_cloud_runtime;
grant execute on function dao_world.record_peak_draw(uuid) to dao_cloud_runtime;

commit;
