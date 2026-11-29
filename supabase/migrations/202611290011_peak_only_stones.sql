begin;
set local lock_timeout = '5s';

-- Private results continue to feed player_results as before.
drop trigger private_victory_stones on dao_game.private_rooms;

-- Apply to every new ledger entry while preserving previously awarded private receipts.
alter table dao_game.stone_rewards add constraint stone_rewards_peak_only
 check (mode = 'peak') not valid;
commit;
