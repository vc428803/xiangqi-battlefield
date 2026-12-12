-- Run separately after the dedicated playtest, admission and settlement checks.
begin;
set local lock_timeout='5s';
do $release$
declare target text := current_setting('dao.release_project',true);
begin
 if target is null or target !~ '^[a-z0-9]{20}$' or target='lqdnhtnndsmwwsldbmnn'
  or (select count(*) from dao_game.private_cloud_release)<>1
  or not exists(select from dao_game.private_cloud_release where project_ref=target)
  or to_regnamespace('dao_acceptance') is not null
  or (dao_world.population()->>'total')::int is distinct from 5000
  or not exists(select from dao_peak.policy where window_minutes in (1,5) and personal_daily_limit=0)
  or not has_function_privilege('dao_cloud_runtime','dao_game.cloud_peak_operation(uuid,text,text)','EXECUTE')
  or has_function_privilege('authenticated','public.dao_enter_peak(text)','EXECUTE')
 then raise exception 'Dedicated cloud game health or policy guard failed'; end if;
end
$release$;
update dao_peak.policy set enabled=true where singleton and not enabled;
select enabled,window_minutes,personal_daily_limit from dao_peak.policy where singleton;
commit;
