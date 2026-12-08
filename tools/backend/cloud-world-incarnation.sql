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
alter table dao_peak.matches alter column turn_seconds set default 30;

create schema if not exists dao_world;
revoke all on schema dao_world from public,anon,authenticated;
grant usage on schema dao_world to dao_cloud_runtime;

create table if not exists dao_world.policy(
 singleton boolean primary key default true check(singleton),
 inactivity_days int not null default 30 check(inactivity_days between 30 and 365)
);
insert into dao_world.policy default values on conflict do nothing;
alter table dao_world.policy add column if not exists offer_hours int not null default 48
 check(offer_hours between 1 and 168);

create table if not exists dao_world.characters(
 number int primary key check(number between 1 and 5000),
 id uuid not null unique, name text not null check(length(name) between 2 and 16),
 gender text not null, appearance text not null check(appearance in ('jade','peak')),
 background text not null, birthplace text not null, realm text,
 location text not null, created_at timestamptz not null default clock_timestamp()
);
create table if not exists dao_world.accounts(
 id uuid primary key, legacy_name text, created_at timestamptz not null default clock_timestamp()
);
create or replace function dao_world.keep_character_identity() returns trigger
language plpgsql set search_path='' as $$
begin
 raise exception 'World character identity is permanent' using errcode='23514';
end$$;
create or replace trigger world_fixed_roster before delete or update of number,id,name on dao_world.characters
 for each row execute function dao_world.keep_character_identity();
create table if not exists dao_world.incarnations(
 id uuid primary key default gen_random_uuid(),
 character int not null references dao_world.characters(number),
 account uuid not null references dao_world.accounts(id),
 generation int not null check(generation>0),
 started_at timestamptz not null, last_active_at timestamptz not null,
 expires_at timestamptz not null, check_at timestamptz not null,
 ended_at timestamptz, end_reason text check(end_reason='inactive'), seen_at timestamptz,
 check(last_active_at>=started_at and expires_at>last_active_at),
 check((ended_at is null)=(end_reason is null) and (ended_at is null or ended_at>=last_active_at)),
 unique(character,generation)
);
create unique index if not exists world_one_live_account on dao_world.incarnations(account) where ended_at is null;
create unique index if not exists world_one_live_character on dao_world.incarnations(character) where ended_at is null;
create index if not exists world_due on dao_world.incarnations(check_at,account) where ended_at is null;
create index if not exists world_account_history on dao_world.incarnations(account,started_at desc);
create table if not exists dao_world.queue(
 account uuid primary key references dao_world.accounts(id),
 ordinal bigint generated always as identity unique,
 queued_at timestamptz not null
);
create table if not exists dao_world.offers(
 id uuid primary key default gen_random_uuid(),
 account uuid not null unique references dao_world.accounts(id),
 character int not null references dao_world.characters(number),
 expires_at timestamptz not null,
 expired boolean not null default false
);
create unique index if not exists world_one_reserved_character on dao_world.offers(character) where not expired;
create index if not exists world_offers_due on dao_world.offers(expires_at,id) where not expired;
create index if not exists world_entries_by_player on dao_peak.entries(player,pool);

-- Independently enforce the verified Google identity in the privileged provisioning routine.
create or replace function dao_world.confirmed_player(player uuid) returns boolean
language sql stable set search_path='' as $$
 select exists (
  select from auth.users u join auth.identities i on i.user_id=u.id
  where u.id=player and i.provider='google' and u.email_confirmed_at is not null
  and dao_game.cloud_email_invited(u.email)
 )
$$;

-- Only a maintenance connection can initialize the fixed roster.
create or replace function dao_world.initialize_roster(roster jsonb) returns int language plpgsql set search_path='' as $$
begin
 if jsonb_array_length(roster)<>5000 then raise exception 'Expected 5000 roster entries'; end if;
 if (select count(distinct item->>'number') from jsonb_array_elements(roster) item)<>5000 then raise exception 'Duplicate roster number'; end if;
 if exists(select from jsonb_to_recordset(roster) submitted(number int,id uuid,name text)
  join dao_world.characters existing using(number)
  where (submitted.id,submitted.name) is distinct from (existing.id,existing.name))
 then raise exception 'Roster differs from an existing permanent character'; end if;
 insert into dao_world.characters(number,id,name,gender,appearance,background,birthplace,realm,location)
 select x.number,x.id,x.name,x.gender,x.appearance,x.background,x.birthplace,x.realm,x.location
 from jsonb_to_recordset(roster) x(number int,id uuid,name text,gender text,appearance text,background text,birthplace text,realm text,location text)
 on conflict(number) do nothing;
 if (select count(*) from dao_world.characters)<>5000 then raise exception 'Incomplete roster'; end if;
 return 5000;
end$$;

create or replace function dao_world.deadline(at_time timestamptz) returns timestamptz
language sql stable set search_path='' as $$
 select at_time+make_interval(hours=>24*inactivity_days) from dao_world.policy
$$;

create or replace function dao_world.condition(expires timestamptz, at_time timestamptz) returns text
language sql immutable set search_path='' as $$
 select case when expires<=at_time then 'completing'
  when expires<=at_time+interval '72 hours' then 'ending'
  when expires<=at_time+interval '240 hours' then 'unstable' else 'normal' end
$$;

create or replace function dao_world.character_json(c dao_world.characters) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('number',c.number,'id',c.id,'name',c.name,'gender',c.gender,'appearance',c.appearance,
  'background',c.background,'birthplace',c.birthplace,'realm',c.realm,'location',c.location,'createdAt',c.created_at,
  'status',case when exists(select from dao_world.incarnations i where i.character=c.number and i.ended_at is null)
    then 'inhabited' when exists(select from dao_world.offers o where o.character=c.number and not o.expired)
    then 'reserved' else 'vacant' end)
$$;

create or replace function dao_world.life_stats(i dao_world.incarnations) returns jsonb
language sql stable set search_path='' as $$
 with results as materialized (
  select mode,mountain,started,ended,outcome,reason from dao_game.player_results
   where player=i.account and started>=floor(extract(epoch from i.started_at)*1000)::bigint
   and (i.ended_at is null or ended<ceil(extract(epoch from i.ended_at)*1000)::bigint)
 )
 select jsonb_build_object(
  'wins',(select count(*) from results where outcome='W'),
  'losses',(select count(*) from results where outcome='L'),
  'draws',(select count(*) from results where outcome='D'),
  'peakMatches',(select count(*) from results where mode='peak'),
  'recent',coalesce((select jsonb_agg(jsonb_build_object('mode',mode,'mountain',mountain,
   'ended',to_timestamp(ended/1000.0),'outcome',outcome,'reason',reason) order by ended desc)
   from (select * from results order by ended desc limit 5) last),'[]'::jsonb))
$$;

create or replace function dao_world.life_json(i dao_world.incarnations, with_stats boolean) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('generation',i.generation,'startedAt',i.started_at,'endedAt',i.ended_at,
  'endReason',i.end_reason,'stats',case when with_stats then dao_world.life_stats(i) end)
$$;

-- Callers hold the account lock. Peak selection already locks the profile row.
create or replace function dao_world.release_due(who uuid, at_time timestamptz) returns boolean
language plpgsql set search_path='' as $$
declare i dao_world.incarnations;
begin
 select * into i from dao_world.incarnations where account=who and ended_at is null and expires_at<=at_time for update;
 if not found then return false; end if;
 perform from public.profiles where id=who for no key update;
 if exists(select from dao_peak.seats s where s.active and s.player=who)
  or exists(select from dao_game.private_seats s join dao_game.private_rooms r using(code)
     where s.player=who and s.active and r.phase='playing') then
  update dao_world.incarnations set check_at=greatest(check_at,at_time+interval '1 minute') where id=i.id;
  return false;
 end if;
 update dao_game.private_rooms r set phase='finished'
 where r.phase='waiting' and exists(select from dao_game.private_seats s where s.code=r.code and s.player=who and s.active);
 update dao_game.private_seats s set active=false
 where s.player=who and s.active and exists(select from dao_game.private_rooms r where r.code=s.code and r.phase='finished');
 delete from dao_peak.entries e using dao_peak.pools p where e.player=who and e.pool=p.id and not p.drawn;
 update dao_world.incarnations set ended_at=at_time,end_reason='inactive' where id=i.id;
 return true;
end$$;

create or replace function dao_world.offer_status(deadline timestamptz, at_time timestamptz) returns text
language sql immutable set search_path='' as $$
 select case when deadline<=at_time then 'offer-expired' else 'offered' end
$$;

create or replace function dao_world.offer_json(o dao_world.offers, at_time timestamptz) returns jsonb
language sql stable set search_path='' as $$
 select case when o.expired or dao_world.offer_status(o.expires_at,at_time)='offer-expired'
  then jsonb_build_object('status','offer-expired')
  else jsonb_build_object('status','offered','offerId',o.id,'claimBy',o.expires_at,'serverTime',at_time) end
$$;

create or replace function dao_world.queue_status(player uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('status','waiting','position',(select count(*) from dao_world.queue q where q.ordinal<=entry.ordinal))
 from dao_world.queue entry where entry.account=player
$$;

create or replace function dao_world.available_characters() returns setof dao_world.characters
language sql stable set search_path='' as $$
 select w.* from dao_world.characters w where not exists(
  select from dao_world.incarnations i where i.character=w.number and i.ended_at is null)
 and not exists(select from dao_world.offers o where o.character=w.number and not o.expired)
$$;

create or replace function dao_world.start_life(player uuid, host_record dao_world.characters, now_at timestamptz)
returns dao_world.incarnations language plpgsql set search_path='' as $$
declare i dao_world.incarnations;
begin
 -- The existing profile insert trigger assigns a sect to new accounts. Existing
 -- profiles and their membership, avatar and historical display name stay intact.
 perform set_config('request.jwt.claim.sub',player::text,true);
 insert into public.profiles(id,display_name,avatar_url)
 values(player,host_record.name,'/avatars/'||host_record.appearance||'.svg')
 on conflict(id) do nothing;
 insert into dao_world.incarnations(character,account,generation,started_at,last_active_at,expires_at,check_at)
 select host_record.number,player,coalesce(max(generation),0)+1,now_at,now_at,dao_world.deadline(now_at),dao_world.deadline(now_at)
 from dao_world.incarnations old where old.character=host_record.number returning * into i;
 return i;
end$$;

-- All decisions about allocation, expiry and claim share the same transaction lock.
create or replace function dao_world.visit_request(player uuid, legacy_name text, purpose text, expected_offer uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare now_at timestamptz; i dao_world.incarnations; previous dao_world.incarnations;
 c dao_world.characters; o dao_world.offers; waiting boolean; head uuid;
begin
 if purpose not in ('restore','rebirth','queue','claim') or ((purpose='claim')<>(expected_offer is not null))
  then raise exception 'Invalid world operation'; end if;
 if not exists(select from dao_world.characters where number=5000) then raise exception 'World roster not initialized'; end if;
 -- Private room admissions and cancellation of expired waiting rooms share this order.
 perform pg_advisory_xact_lock(19794031,1);
 if not dao_world.confirmed_player(player) then
  raise exception 'Verified Google account required' using errcode='42501';
 end if;
 insert into dao_world.accounts(id,legacy_name)
 values(player,(select display_name from public.profiles where id=player)) on conflict do nothing;
 perform from dao_world.accounts a where a.id=player for update;
 now_at:=clock_timestamp();
 perform dao_world.release_due(player,now_at);
 select * into i from dao_world.incarnations where account=player and ended_at is null;
 -- Restoring an account never renews an existing life.
 if not found then
  select * into o from dao_world.offers where account=player;
  if found then
   if not o.expired and dao_world.offer_status(o.expires_at,now_at)='offer-expired' then
    update dao_world.offers set expired=true where id=o.id returning * into o;
   end if;
   if purpose='claim' and not o.expired and o.id=expected_offer then
    select * into c from dao_world.characters where number=o.character;
    i:=dao_world.start_life(player,c,now_at);
    delete from dao_world.offers where id=o.id;
   elsif purpose='rebirth' and o.expired then
    delete from dao_world.offers where id=o.id;
    insert into dao_world.queue(account,queued_at) values(player,now_at) on conflict do nothing;
   else
    return dao_world.offer_json(o,now_at);
   end if;
  end if;
  if i.id is null then
  select * into previous from dao_world.incarnations where account=player order by started_at desc limit 1;
  select exists(select from dao_world.queue where account=player) into waiting;
  if purpose='claim' then return coalesce(dao_world.queue_status(player),jsonb_build_object('status','offer-expired')); end if;
  if previous.id is not null and purpose='restore' and not waiting then
   select * into c from dao_world.characters where number=previous.character;
   return jsonb_build_object('status','returning','previous',dao_world.life_json(previous,true)||jsonb_build_object('character',dao_world.character_json(c)));
  end if;
  if purpose='queue' and not waiting then return null; end if;
  select account into head from dao_world.queue order by ordinal limit 1;
  if head is null or head=player then
   select w.* into c from dao_world.available_characters() w
   order by exists(select from dao_world.incarnations old where old.character=w.number),random() limit 1;
   if found then
    if waiting then
     insert into dao_world.offers(account,character,expires_at)
     select player,c.number,now_at+make_interval(hours=>offer_hours) from dao_world.policy returning * into o;
     delete from dao_world.queue where account=player;
     return dao_world.offer_json(o,now_at);
    end if;
    i:=dao_world.start_life(player,c,now_at);
   end if;
  end if;
  if i.id is null then
   insert into dao_world.queue(account,queued_at) values(player,now_at) on conflict do nothing;
   return dao_world.queue_status(player);
  end if;
  end if;
 end if;
 select * into c from dao_world.characters where number=i.character;
 return jsonb_build_object('status','inhabiting','character',dao_world.character_json(c),
  'life',dao_world.life_json(i,false),'reveal',i.seen_at is null,'incarnationId',i.id,
  'serverTime',now_at,
  'expiresAt',i.expires_at,'lastActiveAt',i.last_active_at,'membership',(
   select jsonb_build_object('role',sm.role,'name',s.name) from public.sect_members sm join public.sects s on s.id=sm.sect_id
   where sm.user_id=player and sm.membership_status='ACTIVE'
  ),'condition',dao_world.condition(i.expires_at,now_at));
end$$;

create or replace function dao_world.visit(player uuid, legacy_name text, purpose text) returns jsonb
language sql volatile security definer set search_path='' as $$
 select dao_world.visit_request(player,legacy_name,purpose,null)
$$;

create or replace function dao_world.candidacy(player uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(
  (select dao_world.offer_json(o,statement_timestamp()) from dao_world.offers o where o.account=player),
  dao_world.queue_status(player),
  (select jsonb_build_object('status','claimed') from dao_world.incarnations i where i.account=player and i.ended_at is null),
  jsonb_build_object('status','offer-expired')
 )
$$;

create or replace function dao_world.expire_offers(batch int) returns int
language plpgsql security definer set search_path='' as $$
declare total int;
begin
 if batch is null or batch not between 1 and 64 then raise exception 'Invalid batch'; end if;
 perform pg_advisory_xact_lock(19794031,1);
 update dao_world.offers set expired=true where id in (
  select id from dao_world.offers where not expired and expires_at<=statement_timestamp()
  order by expires_at,id limit batch
 );
 get diagnostics total=row_count;
 return total;
end$$;

create or replace function dao_world.lease(player uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('expiresAt',i.expires_at,'lastActiveAt',i.last_active_at,'serverTime',statement_timestamp(),
  'condition',dao_world.condition(i.expires_at,statement_timestamp()))
 from dao_world.incarnations i where i.account=player and i.ended_at is null
$$;

create or replace function dao_world.mark_seen(player uuid,life_id uuid) returns boolean
language sql volatile security definer set search_path='' as $$
 with marked as (update dao_world.incarnations set seen_at=coalesce(seen_at,clock_timestamp())
  where account=player and id=life_id and ended_at is null returning id)
 select exists(select from marked)
$$;

create or replace function dao_world.expire_due(batch int) returns int
language plpgsql security definer set search_path='' as $$
declare row_data record; total int:=0; now_at timestamptz:=clock_timestamp();
begin
 if batch is null or batch not between 1 and 64 then raise exception 'Invalid batch'; end if;
 perform pg_advisory_xact_lock(19794031,1);
 for row_data in
  select a.id from dao_world.incarnations i join dao_world.accounts a on a.id=i.account
  where i.ended_at is null and i.check_at<=now_at order by i.check_at,i.account limit batch
  for update of a skip locked
 loop
  if dao_world.release_due(row_data.id,now_at) then total:=total+1; end if;
 end loop;
 return total;
end$$;

create or replace function dao_world.waiting_account() returns uuid
language sql stable security definer set search_path='' as $$
 select q.account from dao_world.queue q
 where exists(select from dao_world.available_characters())
 order by q.ordinal limit 1
$$;

create or replace function dao_world.require_host(player uuid) returns boolean
language sql volatile security definer set search_path='' as $$
 select exists(select from dao_world.accounts a where a.id=player
  and exists(select from dao_world.incarnations i where i.account=player and i.ended_at is null and i.expires_at>clock_timestamp())
  for no key update of a)
$$;

create or replace function dao_world.game_name(player uuid) returns text
language sql stable security definer set search_path='' as $$
 select coalesce(a.legacy_name,c.name) from dao_world.incarnations i
 join dao_world.characters c on c.number=i.character join dao_world.accounts a on a.id=i.account
 where i.account=player and i.ended_at is null
$$;

create or replace function dao_world.guard_admission() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not dao_world.require_host(new.player) then
  raise exception 'A current incarnation is required' using errcode='42501';
 end if;
 return new;
end$$;
create or replace trigger world_private_admission before insert on dao_game.private_seats
 for each row execute function dao_world.guard_admission();
create or replace trigger world_peak_admission before insert on dao_peak.entries
 for each row execute function dao_world.guard_admission();

create or replace function dao_world.prune_pool(pool_id uuid) returns void
language sql volatile security definer set search_path='' as $$
 delete from dao_peak.entries e where e.pool=pool_id and not exists(
  select from dao_world.incarnations i where i.account=e.player and i.ended_at is null and i.expires_at>clock_timestamp())
$$;


create or replace function dao_world.renew_after_peak_result() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.winner is null or new.ruleset_version is distinct from 'xiangqi-capture-v1'
  or new.started_at is null or new.ended_at is null or new.ended_at<new.started_at
  or new.end_reason is null or new.end_reason not in ('general-captured','resignation','timeout')
  then return null; end if;

 update dao_world.incarnations i
 set last_active_at=new.ended_at,expires_at=dao_world.deadline(new.ended_at),check_at=dao_world.deadline(new.ended_at)
 where i.account in (new.red,new.black) and i.ended_at is null
  and i.started_at<=new.started_at and i.last_active_at<new.ended_at;
 return null;
end$$;
create or replace trigger world_peak_result after update of finished on dao_peak.matches
 for each row when (not old.finished and new.finished) execute function dao_world.renew_after_peak_result();

create or replace function dao_world.population() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('total',(select count(*) from dao_world.characters),
 'inhabited',count(*) filter(where ended_at is null),
 'vacant',(select count(*) from dao_world.characters)-count(*) filter(where ended_at is null)
  -(select count(*) from dao_world.offers where not expired),
 'reserved',(select count(*) from dao_world.offers where not expired),
 'ending',count(*) filter(where ended_at is null and expires_at<=statement_timestamp()+interval '72 hours'),
 'incarnations',count(*),'waiting',(select count(*) from dao_world.queue))
 from dao_world.incarnations
$$;

create or replace function dao_world.roster_page(after_number int, term text) returns jsonb
language sql stable security definer set search_path='' as $$
 with batch as materialized (
  select c from dao_world.characters c where c.number>after_number
   and (term='' or strpos(c.name,term)>0 or lpad(c.number::text,5,'0')=term)
  order by c.number limit 21
 ), page as (select c from batch limit 20)
 select jsonb_build_object('characters',coalesce(jsonb_agg(dao_world.character_json(c) order by (c).number),'[]'::jsonb),
 'next',case when (select count(*) from batch)>20 then max((c).number) end) from page
$$;

create or replace function dao_world.history(character_number int,before_generation int) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('character',dao_world.character_json(c),
  'count',(select coalesce(max(generation),0) from dao_world.incarnations where character=c.number),
  'lives',coalesce((select jsonb_agg(dao_world.life_json(i,true) order by i.generation desc)
   from (select * from dao_world.incarnations where character=c.number
    and (before_generation is null or generation<before_generation) order by generation desc limit 5) i),'[]'::jsonb))
 from dao_world.characters c where c.number=character_number
$$;

revoke all on all tables in schema dao_world from public,anon,authenticated,dao_cloud_runtime;
revoke all on all functions in schema dao_world from public,anon,authenticated,dao_cloud_runtime;
grant execute on function dao_world.visit(uuid,text,text),dao_world.visit_request(uuid,text,text,uuid),dao_world.mark_seen(uuid,uuid),dao_world.expire_due(int),
 dao_world.candidacy(uuid),dao_world.expire_offers(int),
 dao_world.waiting_account(),dao_world.require_host(uuid),dao_world.game_name(uuid),dao_world.lease(uuid),dao_world.prune_pool(uuid),
 dao_world.population(),dao_world.roster_page(int,text),dao_world.history(int,int) to dao_cloud_runtime;

-- New profile names come from the roster. Google users retain read access to their own profile.
revoke insert,update on public.profiles from public,anon,authenticated;
revoke insert(id,display_name,avatar_url),update(display_name) on public.profiles from public,anon,authenticated;
grant update(avatar_url) on public.profiles to authenticated;
commit;
