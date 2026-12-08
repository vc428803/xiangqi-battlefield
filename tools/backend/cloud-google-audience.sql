-- Prepare Google registration policy on the dedicated cloud deployment.
-- Set dao.release_project to the verified project reference in this session.
-- Registration remains invite-only until the operator changes the policy flag.
begin;
set local lock_timeout = '5s';

do $$
declare target text := current_setting('dao.release_project', true);
begin
 if target is null or target !~ '^[a-z0-9]{20}$' or target = 'lqdnhtnndsmwwsldbmnn'
  or (select count(*) from dao_game.private_cloud_release) <> 1
  or not exists(select from dao_game.private_cloud_release where project_ref = target)
  or exists(select from dao_peak.policy where enabled) then
  raise exception 'Expected the dedicated playtest database with resource battles closed';
 end if;
end $$;

alter table dao_game.private_cloud_release
 add column if not exists allow_all_google_accounts boolean not null default false;

-- The existing signup hook, restrictive profile policy, and runtime each
-- verify Google identity. This function varies only the invitation requirement.
create or replace function dao_game.cloud_email_invited(candidate text) returns boolean
 language sql stable security definer set search_path = '' as $$
  select coalesce(
   pg_catalog.length(pg_catalog.btrim(candidate)) between 3 and 254
   and pg_catalog.strpos(pg_catalog.btrim(candidate), '@') > 1
   and (
    exists(select from dao_game.private_cloud_release where allow_all_google_accounts)
    or exists(select from dao_game.cloud_invited_emails
              where email = pg_catalog.lower(pg_catalog.btrim(candidate)))
   ), false
  )
 $$;

commit;
