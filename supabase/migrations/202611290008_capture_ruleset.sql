begin;
alter table dao_peak.matches drop constraint matches_ruleset_version_check;
alter table dao_peak.matches add constraint matches_ruleset_version_check
  check (ruleset_version in ('online-turn-v1','xiangqi-casual-v1','xiangqi-capture-v1'));
alter table dao_peak.matches alter column ruleset_version set default 'xiangqi-capture-v1';
commit;
