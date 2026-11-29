begin;
-- Includes previously drawn games whose first move has not yet been written.
alter table dao_peak.matches add column ruleset_version text not null default 'online-turn-v1'
  check (ruleset_version in ('online-turn-v1','xiangqi-casual-v1'));
alter table dao_peak.matches alter column ruleset_version set default 'xiangqi-casual-v1';
commit;
