begin;
set local lock_timeout = '5s';
-- Serialize activation against admission and settlement without updating historical rows.
lock table dao_game.private_rooms, dao_peak.matches in share row exclusive mode;
create table dao_game.stone_activation (
 singleton boolean primary key default true check (singleton),
 enabled_at timestamptz not null default clock_timestamp()
);
insert into dao_game.stone_activation default values;

create table dao_game.stone_wallets (
 player uuid primary key,
 balance bigint not null check (balance >= 0)
);
create table dao_game.stone_rewards (
 id bigint generated always as identity primary key,
 player uuid not null references dao_game.stone_wallets(player),
 mode text not null check (mode in ('private','peak')),
 match_id text not null,
 currency text not null default 'SPIRIT_STONE' check (currency='SPIRIT_STONE'),
 source text not null default 'match_victory' check (source='match_victory'),
 amount smallint not null check (amount between 1 and 5),
 awarded_at timestamptz not null default clock_timestamp(),
 unique (mode,match_id)
);
create index stone_player_history on dao_game.stone_rewards(player,id desc);

-- The first octet of a v4 UUID is random. Reject 255 to give each outcome exactly 51 values.
create function dao_game.roll_stones() returns smallint language plpgsql volatile set search_path='' as $$
declare sample integer;
begin
 loop
  sample := get_byte(uuid_send(gen_random_uuid()),0);
  if sample < 255 then return 1 + sample % 5; end if;
 end loop;
end $$;

-- AFTER the authoritative result becomes final, within the action's existing transaction.
create function dao_game.credit_match_victory() returns trigger language plpgsql set search_path='' as $$
declare
 game_mode text; game_id text; winning_side text; recipient uuid; started timestamptz;
 granted smallint;
begin
 if new.state#>>'{match,ruleset_version}' is distinct from 'xiangqi-capture-v1'
   or coalesce((new.state->>'actionSequence')::int,0)<1 then return null; end if;
 if new.state->>'timeoutLoser' in ('red','black') then
  winning_side := case new.state->>'timeoutLoser' when 'red' then 'black' else 'red' end;
 elsif new.state#>>'{match,result,criterion}' in ('general-captured','resignation')
   and new.state#>>'{match,result,winner}' in ('RED','BLACK') then
  winning_side := lower(new.state#>>'{match,result,winner}');
 else return null;
 end if;
 if tg_table_schema='dao_peak' then
  game_mode := 'peak'; game_id := new.id::text; started := new.started_at;
  recipient := case winning_side when 'red' then new.red else new.black end;
  if new.winner is distinct from recipient or new.ended_at is null then
   raise exception 'Inconsistent peak settlement';
  end if;
 else
  game_mode := 'private'; game_id := new.code; started := to_timestamp(new.started_at/1000.0);
 end if;
 if started is null or started < (select enabled_at from dao_game.stone_activation where singleton) then
  return null;
 end if;
 if game_mode='private' then
  select s.player into strict recipient from dao_game.private_seats s
   join dao_game.private_seats opponent on opponent.code=s.code and opponent.side<>s.side
   where s.code=game_id and s.side=winning_side;
 end if;

 insert into dao_game.stone_wallets(player,balance) values(recipient,0) on conflict do nothing;
 perform from dao_game.stone_wallets where player=recipient for update;
 insert into dao_game.stone_rewards(player,mode,match_id,amount)
  values(recipient,game_mode,game_id,dao_game.roll_stones())
  on conflict (mode,match_id) do nothing returning amount into granted;
 if found then
  update dao_game.stone_wallets set balance=balance+granted where player=recipient;
 end if;
 return null;
end $$;

create trigger private_victory_stones after update of phase on dao_game.private_rooms
 for each row when (old.phase='playing' and new.phase='finished')
 execute function dao_game.credit_match_victory();
create trigger peak_victory_stones after update of finished on dao_peak.matches
 for each row when (not old.finished and new.finished)
 execute function dao_game.credit_match_victory();

alter table dao_game.stone_rewards enable row level security;
alter table dao_game.stone_wallets enable row level security;
revoke all on dao_game.stone_activation, dao_game.stone_rewards, dao_game.stone_wallets from public, anon, authenticated;
revoke all on sequence dao_game.stone_rewards_id_seq from public, anon, authenticated;
revoke all on function dao_game.roll_stones(), dao_game.credit_match_victory() from public, anon, authenticated;
commit;
