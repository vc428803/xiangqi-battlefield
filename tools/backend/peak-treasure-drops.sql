begin;
set local lock_timeout = '5s';
lock table dao_peak.matches in share row exclusive mode;

create table if not exists dao_market.rare_treasures (
 code text primary key,
 name text not null check (length(name) between 1 and 60),
 motif text not null check (motif in ('jade','pearl','seal'))
);

create table if not exists dao_market.mountain_drop_rules (
 mountain text primary key references public.territories(mountain_id),
 matches_per_drop integer not null default 100 check (matches_per_drop > 0),
 enabled_at timestamptz not null default clock_timestamp()
);

create table if not exists dao_market.mountain_drop_pool (
 mountain text not null references dao_market.mountain_drop_rules(mountain),
 treasure text not null references dao_market.rare_treasures(code),
 weight integer not null default 1 check (weight > 0),
 min_completed_matches bigint not null default 100 check (min_completed_matches > 0),
 primary key (mountain,treasure)
);

create table if not exists dao_market.mountain_drop_progress (
 mountain text primary key references dao_market.mountain_drop_rules(mountain),
 completed_matches bigint not null default 0 check (completed_matches >= 0),
 matches_since_milestone bigint not null default 0 check (matches_since_milestone between 0 and completed_matches)
);

create table if not exists dao_market.mountain_drop_matches (
 match_id uuid primary key references dao_peak.matches(id),
 mountain text not null references dao_market.mountain_drop_rules(mountain),
 counted_at timestamptz not null default clock_timestamp()
);

alter table dao_market.mountain_drop_matches
 add column if not exists business_day date,
 add column if not exists player_low uuid,
 add column if not exists player_high uuid;
create unique index if not exists market_one_drop_match_per_pair_day
 on dao_market.mountain_drop_matches(mountain,business_day,player_low,player_high);

create table if not exists dao_market.mountain_drop_tickets (
 mountain text not null references dao_market.mountain_drop_rules(mountain),
 batch_start bigint not null check (batch_start>=0),
 player uuid not null references public.profiles(id),
 qualified_by uuid not null unique references dao_market.mountain_drop_matches(match_id),
 primary key (mountain,batch_start,player)
);

create table if not exists dao_market.mountain_drop_milestones (
 mountain text not null references dao_market.mountain_drop_rules(mountain),
 completed_at_count bigint not null check (completed_at_count > 0),
 unlocked_by uuid not null unique references dao_market.mountain_drop_matches(match_id),
 awarded_by uuid unique references dao_market.mountain_drop_matches(match_id),
 player uuid references public.profiles(id),
 treasure text references dao_market.rare_treasures(code),
 item_id uuid unique references dao_market.items(id),
 awarded_at timestamptz,
 primary key (mountain,completed_at_count),
 check (num_nonnulls(awarded_by,player,treasure,item_id,awarded_at) in (0,5))
);
alter table dao_market.mountain_drop_milestones
 add column if not exists selected_player uuid references public.profiles(id),
 add column if not exists draw_batch_end bigint,
 add column if not exists selected_at timestamptz,
 add column if not exists candidate_count integer check(candidate_count>0);
update dao_market.mountain_drop_milestones m set selected_at=s.counted_at
 from dao_market.mountain_drop_milestones b join dao_market.mountain_drop_matches s on s.match_id=b.unlocked_by
 where m.selected_at is null and m.selected_player is not null
 and b.mountain=m.mountain and b.completed_at_count=m.draw_batch_end;
create index if not exists market_pending_mountain_drops
 on dao_market.mountain_drop_milestones(mountain,completed_at_count) where awarded_by is null;
create index if not exists market_recent_peak_draws
 on dao_market.mountain_drop_milestones(selected_at desc,mountain,completed_at_count desc)
 where selected_at is not null;
create index if not exists market_rare_treasure_issuance on dao_market.mountain_drop_milestones(treasure) where item_id is not null;
create index if not exists market_item_purchase
 on dao_market.auctions(item_id,winner,closed_at desc,id desc) where status='ended';

insert into dao_market.rare_treasures(code,name,motif) values
 ('tidal-jade','潮音玉珮','jade'),('mountain-seal','鎮潮山印','seal'),
 ('moon-pearl','月潮明珠','pearl'),('white-sand-talisman','白沙玉符','jade'),
 ('tide-ring','聽潮玉環','jade'),('cloud-jade','雲紋青玉佩','jade'),
 ('dark-sand-seal','玄砂鎮紙印','seal'),('azure-sky-jade','青霄玉珮','jade'),
 ('celadon-pot','青瓷潮音壺','jade')
on conflict (code) do nothing;

-- Seed only newly configured peaks so a repeat installation preserves tuning.
with added_mountains as (
 insert into dao_market.mountain_drop_rules(mountain)
 select mountain_id from public.territories where territory_type='RESOURCE_ZONE'
 on conflict (mountain) do nothing returning mountain
)
insert into dao_market.mountain_drop_pool(mountain,treasure)
 select m.mountain,t.code from added_mountains m cross join dao_market.rare_treasures t;

insert into dao_market.mountain_drop_progress(mountain)
 select mountain from dao_market.mountain_drop_rules on conflict (mountain) do nothing;

create or replace function dao_market.mint_peak_treasure()
returns trigger language plpgsql set search_path='' as $$
declare
 rules dao_market.mountain_drop_rules%rowtype;
 progress dao_market.mountain_drop_progress%rowtype;
 winner_side text;
 minimum_moves integer;
 draw_start bigint;
 milestone dao_market.mountain_drop_milestones%rowtype;
 chosen dao_market.rare_treasures%rowtype;
 minted uuid;
begin
 if new.ruleset_version<>'xiangqi-capture-v1' or new.started_at is null or new.ended_at is null
   or new.state#>>'{match,ruleset_version}' is distinct from 'xiangqi-capture-v1'
   or coalesce((new.state->>'actionSequence')::int,0)<1 then return null; end if;

 if new.end_reason='timeout' and new.state->>'timeoutLoser' in ('red','black') then
  winner_side:=case new.state->>'timeoutLoser' when 'red' then 'black' else 'red' end;
 elsif new.end_reason in ('general-captured','resignation') and new.state#>>'{match,result,winner}' in ('RED','BLACK') then
  winner_side:=lower(new.state#>>'{match,result,winner}');
 elsif new.end_reason in ('repetition','no-progress') and new.state#>>'{match,result,winner}'='DRAW' then
  winner_side:=null;
 else return null;
 end if;
 if new.winner is distinct from (case winner_side when 'red' then new.red when 'black' then new.black end) then
  raise exception 'Inconsistent peak settlement';
 end if;

 select r.* into rules from dao_market.mountain_drop_rules r
 join public.territories t on t.mountain_id=r.mountain
 where r.mountain=new.mountain and t.territory_type='RESOURCE_ZONE';
 if not found or new.started_at<rules.enabled_at then return null; end if;

 -- Count actual moves from each seat. Longer play is required when a player concedes or times out.
 minimum_moves:=case when new.end_reason in ('resignation','timeout') then 4 else 1 end;
 if exists(
  select from (values(new.red),(new.black)) seat(player)
  where (select count(*) from (
   select from dao_peak.actions a where a.match_id=new.id and a.player=seat.player
    and a.entry->>'kind'='MOVE' and jsonb_typeof(a.entry->'move')='object'
   limit minimum_moves
  ) moves)<minimum_moves
 ) then return null; end if;

 insert into dao_market.mountain_drop_matches(match_id,mountain,business_day,player_low,player_high)
 values(new.id,new.mountain,new.day,least(new.red,new.black),greatest(new.red,new.black))
 on conflict do nothing;
 if not found then return null; end if;

 -- One row lock per mountain serializes milestones, including parallel finishes.
 insert into dao_market.mountain_drop_progress as p(mountain,completed_matches,matches_since_milestone)
 values(new.mountain,1,1)
 on conflict (mountain) do update set completed_matches=p.completed_matches+1,
  matches_since_milestone=p.matches_since_milestone+1
 returning * into progress;
 draw_start:=progress.completed_matches-progress.matches_since_milestone;
 if new.winner is not null then
  insert into dao_market.mountain_drop_tickets(mountain,batch_start,player,qualified_by)
  values(new.mountain,draw_start,new.winner,new.id) on conflict (mountain,batch_start,player) do nothing;
 end if;
 if progress.matches_since_milestone>=rules.matches_per_drop then
  insert into dao_market.mountain_drop_milestones(mountain,completed_at_count,unlocked_by)
   values(new.mountain,progress.completed_matches,new.id);
  update dao_market.mountain_drop_progress set matches_since_milestone=0 where mountain=new.mountain;
  -- Close the lottery with a fixed pool. Earlier all-draw batches can carry an unassigned prize.
  -- Each eligible account can be selected at most once by this batch, even when prizes carried over.
  with tickets as materialized (
   select player,row_number() over (order by gen_random_uuid(),player) as rank
   from dao_market.mountain_drop_tickets where mountain=new.mountain and batch_start=draw_start
  ), unassigned as (
   select completed_at_count from dao_market.mountain_drop_milestones
   where mountain=new.mountain and awarded_by is null and selected_player is null
   order by completed_at_count limit (select count(*) from tickets)
  ), prizes as (
   select completed_at_count,row_number() over (order by completed_at_count) as rank from unassigned
  )
  update dao_market.mountain_drop_milestones m set selected_player=tickets.player,draw_batch_end=progress.completed_matches,
   selected_at=statement_timestamp(),candidate_count=(select count(*) from tickets)
  from prizes join tickets using(rank)
  where m.mountain=new.mountain and m.completed_at_count=prizes.completed_at_count;
  perform pg_notify('dao_peak_draws','changed');
 end if;

 select * into milestone from dao_market.mountain_drop_milestones
 where mountain=new.mountain and awarded_by is null and selected_player is not null
 order by completed_at_count limit 1;
 if not found then return null; end if;

 with pool as materialized (
  select treasure,sum(weight) over (order by treasure) as ceiling
  from dao_market.mountain_drop_pool
  where mountain=new.mountain and min_completed_matches<=progress.completed_matches
 ), draw as materialized (select random()*max(ceiling) as value from pool)
 select t.* into chosen from pool join dao_market.rare_treasures t on t.code=pool.treasure
 where pool.ceiling>(select value from draw) order by pool.ceiling limit 1;
 if not found then return null; end if;

 insert into dao_market.items(owner,name,motif) values(milestone.selected_player,chosen.name,chosen.motif) returning id into minted;
 update dao_market.mountain_drop_milestones set
  awarded_by=new.id,player=milestone.selected_player,treasure=chosen.code,item_id=minted,awarded_at=clock_timestamp()
 where mountain=new.mountain and completed_at_count=milestone.completed_at_count;
 perform pg_notify('dao_peak_draws','changed');
 return null;
end
$$;

create or replace trigger peak_treasure_drops after update of finished on dao_peak.matches
 for each row when (not old.finished and new.finished) execute function dao_market.mint_peak_treasure();

-- A carried-over prize uses the batch in which it was drawn, even if it unlocked earlier.
create or replace function dao_market.peak_draw_batch_start(peak text,batch_end bigint)
returns bigint language sql stable set search_path='' as $$
 select coalesce((
  select completed_at_count from dao_market.mountain_drop_milestones
  where mountain=peak and completed_at_count<batch_end
  order by completed_at_count desc limit 1
 ),0)
$$;

create or replace function dao_market.peak_draw_roster(viewer uuid,peak text,milestone bigint)
returns jsonb language sql stable security definer set search_path='' as $$
 with permitted_draw as (
  select d.mountain,d.selected_player,mine.batch_start
  from dao_market.mountain_drop_milestones d
  join dao_market.mountain_drop_tickets mine on mine.mountain=d.mountain and mine.player=viewer
   and mine.batch_start=dao_market.peak_draw_batch_start(d.mountain,d.draw_batch_end)
  where d.mountain=peak and d.completed_at_count=milestone
   and d.selected_at is not null and d.candidate_count is not null
 )
 select jsonb_build_object('participants',jsonb_agg(
  jsonb_build_object('name',p.display_name,'isWinner',t.player=d.selected_player,'isViewer',t.player=viewer)
  order by (t.player=d.selected_player) desc,p.display_name,t.player
 ))
 from permitted_draw d
 join dao_market.mountain_drop_tickets t using(mountain,batch_start)
 join public.profiles p on p.id=t.player
 having count(*)>0
$$;

create or replace function dao_market.peak_draw_directory(viewer uuid,peak text)
returns jsonb language sql stable security definer set search_path='' as $$
 with waiting as (
  select mountain,count(*) filter(where selected_player is null) as waiting_draw,
   count(*) filter(where selected_player is not null) as waiting_award
  from dao_market.mountain_drop_milestones
  where awarded_by is null and (peak is null or mountain=peak)
  group by mountain
 ), directory as (
  select r.mountain as id,m.name,r.matches_per_drop as target,p.matches_since_milestone as progress,
   greatest(0,r.matches_per_drop-p.matches_since_milestone) as remaining,
   coalesce(w.waiting_draw,0) as "waitingDraw",coalesce(w.waiting_award,0) as "waitingAward",
   mine.player is not null as "hasTicket"
  from dao_market.mountain_drop_rules r
  join dao_market.mountain_drop_progress p on p.mountain=r.mountain
  join public.territories t on t.mountain_id=r.mountain and t.territory_type='RESOURCE_ZONE'
  join public.mountains m on m.id=r.mountain
  left join waiting w on w.mountain=r.mountain
  left join dao_market.mountain_drop_tickets mine
   on mine.mountain=r.mountain and mine.batch_start=p.completed_matches-p.matches_since_milestone and mine.player=viewer
  where peak is null or r.mountain=peak
 ), latest as (
  select * from dao_market.mountain_drop_milestones where selected_at is not null and (peak is null or mountain=peak)
  order by selected_at desc,mountain,completed_at_count desc limit 12
 ), recent as (
  select m.mountain,p.name,m.completed_at_count as milestone,m.draw_batch_end as batch,
   m.selected_at as "drawnAt",m.awarded_at as "awardedAt",m.candidate_count as "candidateCount",
   coalesce(m.selected_player=viewer,false) as "isWinner",
   case when m.player=viewer and i.owner=viewer then m.item_id end as "awardItemId",
   m.candidate_count is not null and exists(
    select from dao_market.mountain_drop_tickets t where t.mountain=m.mountain and t.player=viewer
     and t.batch_start=dao_market.peak_draw_batch_start(m.mountain,m.draw_batch_end)
   ) as "canViewRoster",
   case when m.awarded_at is not null then jsonb_build_object('name',t.name,'motif',t.motif) end as prize
  from latest m
  join public.mountains p on p.id=m.mountain
  left join dao_market.rare_treasures t on t.code=m.treasure
  left join dao_market.items i on i.id=m.item_id and m.player=viewer
 )
 select jsonb_build_object('peaks',coalesce(jsonb_agg(to_jsonb(d) order by d.remaining,d.id),'[]'::jsonb),
  'recentDraws',(select coalesce(jsonb_agg(to_jsonb(r) order by r."drawnAt" desc,r.mountain,r.milestone desc),'[]'::jsonb) from recent r),
  'updatedAt',statement_timestamp()) from directory d
$$;

create or replace function dao_market.peak_draw_directory(viewer uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select dao_market.peak_draw_directory(viewer,null)
$$;

create or replace function dao_market.treasure_collection(viewer uuid, search text, after_id uuid, selected uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with candidates as materialized (
  select id,name,motif from dao_market.items
  where owner=viewer and (selected is null or id=selected)
   and (after_id is null or id>after_id) and (search='' or strpos(lower(name),lower(search))>0)
  order by id limit 13
 ), page as (
  select * from candidates order by id limit 12
 )
 select jsonb_build_object(
  'items',coalesce(jsonb_agg(jsonb_build_object(
   'id',i.id,'name',i.name,'motif',i.motif,'activeAuctionId',listing.id,
   'acquisition',case when purchase.id is not null then 'auction'
    when source.player=viewer then 'draw' else 'unrecorded' end,
   'acquiredAt',coalesce(purchase.closed_at,case when source.player=viewer then source.awarded_at end),
   'origin',case when source.item_id is not null then jsonb_build_object(
    'mountainId',source.mountain,'mountainName',m.name,'milestone',source.completed_at_count,'awardedAt',source.awarded_at) end
  ) order by i.id),'[]'::jsonb),
  'next',case when (select count(*) from candidates)>12 then (select id from page order by id desc limit 1) end
 )
 from page i
 left join dao_market.auctions listing on listing.item_id=i.id and listing.status='active'
 left join lateral (
  select a.id,a.closed_at from dao_market.auctions a where a.item_id=i.id and a.winner=viewer and a.status='ended'
  order by a.closed_at desc,a.id desc limit 1
 ) purchase on true
 left join dao_market.mountain_drop_milestones source on source.item_id=i.id
 left join public.mountains m on m.id=source.mountain
$$;

revoke all on dao_market.rare_treasures,dao_market.mountain_drop_rules,dao_market.mountain_drop_pool,
 dao_market.mountain_drop_progress,dao_market.mountain_drop_matches,dao_market.mountain_drop_milestones,
 dao_market.mountain_drop_tickets
 from public,anon,authenticated,dao_game_runtime;
revoke all on function dao_market.mint_peak_treasure() from public,anon,authenticated,dao_game_runtime;
revoke all on function dao_market.peak_draw_directory(uuid) from public,anon,authenticated;
grant execute on function dao_market.peak_draw_directory(uuid) to dao_game_runtime;
revoke all on function dao_market.peak_draw_directory(uuid,text) from public,anon,authenticated;
grant execute on function dao_market.peak_draw_directory(uuid,text) to dao_game_runtime;
revoke all on function dao_market.peak_draw_batch_start(text,bigint) from public,anon,authenticated;
revoke all on function dao_market.peak_draw_roster(uuid,text,bigint) from public,anon,authenticated;
grant execute on function dao_market.peak_draw_roster(uuid,text,bigint) to dao_game_runtime;
revoke all on function dao_market.treasure_collection(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function dao_market.treasure_collection(uuid,text,uuid,uuid) to dao_game_runtime;
commit;
