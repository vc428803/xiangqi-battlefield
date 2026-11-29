begin;
update dao_peak.policy set personal_daily_limit=3,enabled=false;
alter table dao_peak.policy add column window_minutes integer not null default 5 check(window_minutes>0 and 60%window_minutes=0);
-- The five-minute window ending at midnight belongs to the new Taipei day.
alter table dao_peak.pools drop constraint pools_check1;
alter table dao_peak.pools add column scheduled boolean not null default false;
alter table dao_peak.pools add constraint scheduled_quota_day check
 (not scheduled or day=(draw_after at time zone 'Asia/Taipei')::date);
create unique index canonical_peak_window on dao_peak.pools(mountain,opens) where scheduled;
create index due_peak_windows on dao_peak.pools(draw_after) where scheduled and not drawn;
create table dao_peak.applications (
 player uuid primary key references public.profiles, pool uuid not null references dao_peak.pools,
 window_start timestamptz not null, ticket uuid not null, cancelled boolean not null default false
);
alter table dao_peak.applications enable row level security;
alter table dao_peak.matches add column started_at timestamptz,
 add column ended_at timestamptz, add column end_reason text, add column state jsonb, add column deadline timestamptz;
create function dao_peak.start_match() returns trigger language plpgsql set search_path='' as $$
begin
 new.started_at:=clock_timestamp();
 if new.day<>(new.started_at at time zone 'Asia/Taipei')::date then raise exception 'Draw date expired'; end if;
 new.deadline:=new.started_at+interval '30 seconds'; return new;
end $$;
create trigger peak_start before insert on dao_peak.matches for each row execute function dao_peak.start_match();
create index due_peak_matches on dao_peak.matches(deadline) where not finished;
create table dao_peak.actions(match_id uuid references dao_peak.matches,seq integer not null,player uuid,
 request text,entry jsonb not null,primary key(match_id,seq),unique(match_id,player,request));
alter table dao_peak.actions enable row level security;

create function dao_peak.next_draw(ts timestamptz, minutes integer) returns timestamptz language sql immutable set search_path='' as $$
 select date_bin(make_interval(mins=>minutes),ts,'2000-01-01 00:00:00Z'::timestamptz)+make_interval(mins=>minutes)
$$;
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
 if (select count(*) from dao_peak.seats where player=uid and day=quota_day)>=pol.personal_daily_limit then raise exception 'Personal quota exhausted'; end if;
 if (select count(*) from dao_peak.matches where mountain=mountain_id and day=quota_day)>=10 then raise exception 'Peak full'; end if;
 insert into dao_peak.pools(mountain,day,opens,closes,draw_after,expires,scheduled)
 values(mountain_id,quota_day,opening,boundary,boundary,boundary+make_interval(mins=>pol.window_minutes),true)
 on conflict(mountain,opens) where scheduled do nothing;
 select id into strict pool_id from dao_peak.pools where mountain=mountain_id and opens=opening and scheduled and not drawn for share;
 if clock_timestamp()>=boundary then raise exception 'Registration window closed'; end if;
 ballot:=case when prev.window_start=opening then prev.ticket else gen_random_uuid() end;
 insert into dao_peak.entries values(pool_id,uid,ballot) on conflict do nothing;
 insert into dao_peak.applications values(uid,pool_id,opening,ballot,false) on conflict(player) do update
 set pool=excluded.pool,window_start=excluded.window_start,ticket=excluded.ticket,cancelled=false;
 return pool_id;
end $$;
create function public.dao_cancel_peak(mountain_id text) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); p dao_peak.pools;
begin
 perform from public.profiles where id=uid for no key update;
 select w.* into p from dao_peak.applications a join dao_peak.pools w on w.id=a.pool where a.player=uid and w.mountain=mountain_id for share of w;
 if not found then return; end if;
 if clock_timestamp()>=p.closes then raise exception 'Registration window closed'; end if;
 update dao_peak.applications set cancelled=true where player=uid;
 delete from dao_peak.entries where pool=p.id and player=uid;
end $$;
create function public.dao_peak_status(mountain_id text) returns jsonb language sql stable security definer set search_path='' as $$
 with cfg as (select *,dao_peak.next_draw(statement_timestamp(),window_minutes) as boundary from dao_peak.policy),
 w as (select p.* from dao_peak.pools p,cfg where p.scheduled and p.mountain=mountain_id and p.closes=cfg.boundary),
 a as (select p.*,a.cancelled from dao_peak.applications a join dao_peak.pools p on p.id=a.pool where a.player=auth.uid() and p.mountain=mountain_id),
 game as (select m.* from dao_peak.seats s join dao_peak.matches m on m.id=s.match_id where s.player=auth.uid() and m.mountain=mountain_id order by m.started_at desc nulls last limit 1)
 select jsonb_build_object('enabled',enabled,'serverTime',statement_timestamp(),'nextDraw',boundary,
 'used',(select count(*) from dao_peak.matches where mountain=mountain_id and day=(boundary at time zone 'Asia/Taipei')::date),
 'participants',(select count(*) from dao_peak.entries where pool=(select id from w)),
 'personal',(select count(*) from dao_peak.seats where player=auth.uid() and day=(boundary at time zone 'Asia/Taipei')::date),
 'personalLimit',personal_daily_limit,'matchId',(select id from game),
 'awaitingWorker',exists(select from a where not cancelled and not drawn
   and closes<=statement_timestamp() and statement_timestamp()<expires),
 'status',case when exists(select from game where not finished) then 'selected'
 when exists(select from a where not cancelled and not drawn and expires>statement_timestamp()) then 'waiting'
 when exists(select from game,a where game.pool=a.id and game.finished) then 'finished'
 when exists(select from a where not cancelled and (drawn or expires<=statement_timestamp())) then 'lost' else 'idle' end)
 from cfg where exists(select from public.territories where territories.mountain_id=$1 and territory_type='RESOURCE_ZONE')
$$;
revoke all on function public.dao_peak_status(text),public.dao_cancel_peak(text) from public,anon,authenticated;
grant execute on function public.dao_peak_status(text) to anon,authenticated;
grant execute on function public.dao_cancel_peak(text) to authenticated;
revoke all on all functions in schema dao_peak from public,anon,authenticated;
commit;
