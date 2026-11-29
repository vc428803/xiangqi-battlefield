begin;
create schema dao_peak;
revoke all on schema dao_peak from public, anon, authenticated;

-- No production signup window is seeded. NULL means the personal limit is undecided.
create table dao_peak.policy (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 personal_daily_limit integer check(personal_daily_limit >= 0),
 check(not enabled or personal_daily_limit is not null)
);
insert into dao_peak.policy default values;
create table dao_peak.pools (
 id uuid primary key default gen_random_uuid(),
 mountain text not null references public.territories(mountain_id),
 day date not null, opens timestamptz not null, closes timestamptz not null,
 draw_after timestamptz not null, expires timestamptz not null, drawn boolean not null default false,
 check(opens < closes and closes <= draw_after and draw_after < expires),
 check(day=(opens at time zone 'Asia/Taipei')::date and day=((expires-interval '1 microsecond') at time zone 'Asia/Taipei')::date),
 unique(id,mountain,day)
);
create index pool_window on dao_peak.pools(mountain,day,opens) where not drawn;
create function dao_peak.resource_only() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(select from public.territories where mountain_id=new.mountain and territory_type='RESOURCE_ZONE') then
  raise exception 'Permanent headquarters cannot host contests' using errcode='23514';
 end if;
 return new;
end $$;
create trigger resource_only before insert or update of mountain on dao_peak.pools for each row execute function dao_peak.resource_only();

create table dao_peak.entries (
 pool uuid not null references dao_peak.pools, player uuid not null references public.profiles,
 ticket uuid not null default gen_random_uuid(), primary key(pool,player)
);
create index pool_lottery on dao_peak.entries(pool,ticket,player);
create table dao_peak.days (
 mountain text not null references public.territories(mountain_id), day date not null, primary key(mountain,day)
);
create table dao_peak.matches (
 id uuid primary key default gen_random_uuid(), pool uuid not null, mountain text not null, day date not null,
 slot smallint not null check(slot between 1 and 10), unique(mountain,day,slot),
 foreign key(pool,mountain,day) references dao_peak.pools(id,mountain,day),
 foreign key(mountain,day) references dao_peak.days,
 red uuid not null references public.profiles, black uuid not null references public.profiles, check(red<>black),
 finished boolean not null default false, winner uuid check(winner=red or winner=black)
);
create index matches_in_pool on dao_peak.matches(pool);
create table dao_peak.seats (
 match_id uuid not null references dao_peak.matches, pool uuid not null references dao_peak.pools,
 player uuid not null references public.profiles, day date not null, active boolean not null default true,
 primary key(pool,player), unique(match_id,player)
);
create unique index one_live_resource_match on dao_peak.seats(player) where active;
create index personal_daily_appearances on dao_peak.seats(player,day);

create function public.dao_enter_peak(mountain_id text) returns uuid language plpgsql security definer set search_path='' as $$
declare player_id uuid:=auth.uid(); chosen uuid; personal_limit integer; business_day date;
begin
 if player_id is null or not exists(select from public.profiles where id=player_id)
 or not exists(select from auth.identities where user_id=player_id and provider='google') then
  raise exception 'Google player profile required' using errcode='42501';
 end if;
 select personal_daily_limit into personal_limit from dao_peak.policy where enabled for share;
 if not found then raise exception 'Registration disabled'; end if;
 if exists(select from dao_peak.seats where player=player_id and active) then raise exception 'Already playing'; end if;
 select p.id,p.day into strict chosen,business_day from dao_peak.pools p where p.mountain=mountain_id
 and p.day=(clock_timestamp() at time zone 'Asia/Taipei')::date and not p.drawn
 and p.opens<=clock_timestamp() and clock_timestamp()<p.closes for share;
 if personal_limit>0 and (select count(*) from dao_peak.seats where player=player_id and day=business_day)>=personal_limit
 then raise exception 'Personal quota exhausted'; end if;
 insert into dao_peak.entries(pool,player) values(chosen,player_id) on conflict do nothing;
 return chosen;
end $$;
revoke all on function public.dao_enter_peak(text) from public,anon,authenticated;
grant execute on function public.dao_enter_peak(text) to authenticated;

-- The worker supplies only a pool ID. Retried draws return the number already formed.
create function dao_peak.draw(pool_id uuid) returns integer language plpgsql set search_path='' as $$
declare p dao_peak.pools; lim integer; used integer; picked uuid[]; n integer; slot_no integer; game uuid;
begin
 select * into strict p from dao_peak.pools where id=pool_id for update;
 if p.drawn then return (select count(*) from dao_peak.matches where pool=p.id); end if;
 select personal_daily_limit into strict lim from dao_peak.policy where enabled for share;
 if clock_timestamp()<p.draw_after or clock_timestamp()>=p.expires then raise exception 'Outside draw window'; end if;
 insert into dao_peak.days values(p.mountain,p.day) on conflict do nothing;
 perform from dao_peak.days where mountain=p.mountain and day=p.day for update;
 if clock_timestamp()>=p.expires then raise exception 'Draw expired'; end if;
 select count(*) into used from dao_peak.matches where mountain=p.mountain and day=p.day;
 -- Stable random tickets are assigned on entry; retries cannot buy a better ticket.
 -- Lock only candidates that fit the remaining seats. Skip players claimed by concurrent peaks.
 select array_agg(s.player order by s.ticket,s.player) into picked from (
  select e.player,e.ticket from dao_peak.entries e join public.profiles pf on pf.id=e.player
  where e.pool=p.id and not exists(select from dao_peak.seats where player=e.player and active)
  and exists(select from auth.identities where user_id=e.player and provider='google')
  and (lim=0 or (select count(*) from dao_peak.seats where player=e.player and day=p.day)<lim)
  order by e.ticket,e.player limit (10-used)*2 for no key update of pf skip locked
 ) s;
 -- Fresh statement snapshot after obtaining player locks, including other draws that just committed.
 select array_agg(x order by ord) into picked from unnest(picked) with ordinality u(x,ord)
 where not exists(select from dao_peak.seats where player=x and active)
 and (lim=0 or (select count(*) from dao_peak.seats where player=x and day=p.day)<lim);
 n:=coalesce(cardinality(picked),0)/2;
 for i in 1..n loop
  slot_no:=used+i;
  insert into dao_peak.matches(pool,mountain,day,slot,red,black)
  values(p.id,p.mountain,p.day,slot_no,picked[2*i-1],picked[2*i]) returning id into game;
  insert into dao_peak.seats(match_id,pool,player,day) values
   (game,p.id,picked[2*i-1],p.day),(game,p.id,picked[2*i],p.day);
 end loop;
 update dao_peak.pools set drawn=true where id=p.id;
 return n;
end $$;

-- Only trusted server settlement may end a game. A draw has a NULL winner.
create function dao_peak.finish(game uuid, winning_player uuid) returns void language plpgsql set search_path='' as $$
declare m dao_peak.matches;
begin
 select * into strict m from dao_peak.matches where id=game for update;
 if m.finished then
  if m.winner is distinct from winning_player then raise exception 'Conflicting result'; end if;
  return;
 end if;
 update dao_peak.matches set finished=true,winner=winning_player where id=game;
 update dao_peak.seats set active=false where match_id=game;
end $$;

create index pool_expiration on dao_peak.pools(expires);
create function public.dao_my_peak_match() returns table(match_id uuid,mountain_id text,side text)
language sql stable security definer set search_path='' as $$
 select m.id,m.mountain,case when m.red=s.player then 'red' else 'black' end
 from dao_peak.seats s join dao_peak.matches m on m.id=s.match_id
 where s.player=(select auth.uid()) and s.active
$$;
revoke all on function public.dao_my_peak_match() from public,anon,authenticated;
grant execute on function public.dao_my_peak_match() to authenticated;
create function dao_peak.cleanup(pool_id uuid) returns integer language plpgsql set search_path='' as $$
declare removed integer;
begin
 delete from dao_peak.entries e using (
  select q.player from dao_peak.entries q join dao_peak.pools p on p.id=q.pool
  where q.pool=pool_id and (p.drawn or p.expires<=clock_timestamp())
  limit 500 for update of q skip locked
 ) stale where e.pool=pool_id and e.player=stale.player;
 get diagnostics removed=row_count; return removed;
end $$;
revoke all on all functions in schema dao_peak from public,anon,authenticated;
revoke all on all tables in schema dao_peak from public,anon,authenticated;
alter table dao_peak.policy enable row level security;
alter table dao_peak.pools enable row level security;
alter table dao_peak.entries enable row level security;
alter table dao_peak.days enable row level security;
alter table dao_peak.matches enable row level security;
alter table dao_peak.seats enable row level security;
commit;
