-- Isolated local installation after the peak wallet and runtime role.
begin;
set local lock_timeout = '5s';
do $$ begin
 if current_database() <> 'dao_peak_test' or inet_server_addr() is distinct from inet '127.0.0.1'
  or to_regprocedure('dao_acceptance.runtime_directory()') is null then
  raise exception 'Local game acceptance database required';
 end if;
end $$;

create table dao_game.computer_stone_rewards (
 id bigint primary key default nextval('dao_game.stone_rewards_id_seq'::regclass),
 player uuid not null references dao_game.stone_wallets(player),
 match_id uuid not null,
 amount smallint not null default 1 check (amount = 1),
 awarded_at timestamptz not null,
 award_day date not null check (award_day = (awarded_at at time zone 'Asia/Taipei')::date),
 unique (player, match_id),
 unique (player, award_day)
);
create index computer_stone_player_history on dao_game.computer_stone_rewards(player,id desc);

alter table dao_game.computer_stone_rewards enable row level security;
revoke all on dao_game.computer_stone_rewards from public, anon, authenticated, dao_game_runtime;
grant select on dao_game.computer_stone_rewards to dao_game_runtime;
create policy game_read_computer_receipts on dao_game.computer_stone_rewards
 for select to dao_game_runtime using (player = (select auth.uid()));

-- Only the game runtime calls this after replaying and validating the submitted game.
create function dao_game.credit_computer_victory(game uuid) returns jsonb
 language plpgsql security definer set search_path = '' as $$
declare
 recipient uuid := auth.uid();
 current_balance bigint;
 awarded_time timestamptz;
 granted smallint := 1;
begin
 if game is null or recipient is null or not exists (select from public.profiles where id = recipient) then
  raise exception using errcode = '42501', message = 'Verified player profile required';
 end if;

 insert into dao_game.stone_wallets(player,balance) values(recipient,0) on conflict do nothing;
 select balance into strict current_balance from dao_game.stone_wallets where player = recipient for update;
 if not exists (select from dao_game.computer_stone_rewards where player = recipient and match_id = game) then
  awarded_time := clock_timestamp();
  insert into dao_game.computer_stone_rewards(player,match_id,awarded_at,award_day)
   values(recipient,game,awarded_time,(awarded_time at time zone 'Asia/Taipei')::date)
   on conflict (player,award_day) do nothing returning amount into granted;
  if found then
   update dao_game.stone_wallets set balance = balance + granted where player = recipient
    returning balance into strict current_balance;
  end if;
 end if;
 return jsonb_build_object('amount',coalesce(granted,0),'balance',current_balance::text);
end $$;
revoke all on function dao_game.credit_computer_victory(uuid) from public, anon, authenticated;
grant execute on function dao_game.credit_computer_victory(uuid) to dao_game_runtime;
commit;
