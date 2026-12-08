-- Apply only to a dedicated invitation-test Supabase project after the existing migrations.
-- Set dao.release_project to that project's ref in this database session before executing.
begin;
set local lock_timeout = '5s';

do $$
declare target text:=current_setting('dao.release_project',true);
begin
 if target is null or target !~ '^[a-z0-9]{20}$' or target='lqdnhtnndsmwwsldbmnn'
  or exists(select from public.profiles)
  or exists(select from auth.users)
  or exists(select from dao_game.private_rooms)
  or exists(select from dao_peak.matches)
  or exists(select from dao_peak.policy where enabled)
  or not exists(select from pg_constraint where conrelid='dao_game.stone_rewards'::regclass and conname='stone_rewards_peak_only')
  or to_regnamespace('dao_acceptance') is not null then
  raise exception 'Expected a fresh standalone invitation database with resource battles closed';
 end if;
end $$;

create role dao_cloud_runtime login noinherit nosuperuser nocreatedb nocreaterole
 noreplication nobypassrls connection limit 12;
grant connect on database postgres to dao_cloud_runtime;
grant usage on schema dao_game,auth to dao_cloud_runtime;

create table dao_game.private_cloud_release (
 project_ref text primary key check(project_ref ~ '^[a-z0-9]{20}$')
);
insert into dao_game.private_cloud_release values(current_setting('dao.release_project'));
create table dao_game.cloud_invited_emails (
 email text primary key check(email=lower(btrim(email)) and length(email) between 3 and 254)
);
alter table dao_game.cloud_invited_emails enable row level security;
revoke all on dao_game.private_cloud_release,dao_game.cloud_invited_emails from public,anon,authenticated;
grant select on dao_game.private_cloud_release to dao_cloud_runtime;

create function dao_game.cloud_email_invited(candidate text) returns boolean
 language sql stable security definer set search_path='' as $$
  select exists(select from dao_game.cloud_invited_emails where email=pg_catalog.lower(pg_catalog.btrim(candidate)))
 $$;
revoke all on function dao_game.cloud_email_invited(text) from public,anon,authenticated;
grant execute on function dao_game.cloud_email_invited(text) to dao_cloud_runtime;

create function public.dao_cloud_invited_signup(event jsonb) returns jsonb
 language sql stable security definer set search_path='' as $$
  select case when event#>>'{user,app_metadata,provider}'='google'
   and dao_game.cloud_email_invited(event#>>'{user,email}') then '{}'::jsonb
   else '{"error":{"http_code":403,"message":"Invited Google account required"}}'::jsonb end
 $$;
revoke all on function public.dao_cloud_invited_signup(jsonb) from public,anon,authenticated;
grant execute on function public.dao_cloud_invited_signup(jsonb) to supabase_auth_admin;

-- Independently protect direct profile inserts even if the Auth hook is disabled.
create function public.dao_cloud_profile_allowed() returns boolean
 language sql stable security definer set search_path='' as $$
  select exists(select from auth.users u join auth.identities i on i.user_id=u.id
   where u.id=(select auth.uid()) and i.provider='google' and u.email_confirmed_at is not null
   and dao_game.cloud_email_invited(u.email))
 $$;
revoke all on function public.dao_cloud_profile_allowed() from public,anon;
grant execute on function public.dao_cloud_profile_allowed() to authenticated;
create policy cloud_invite_profile on public.profiles as restrictive for insert to authenticated
 with check ((select public.dao_cloud_profile_allowed()));

grant select on dao_game.private_rooms,dao_game.private_seats,dao_game.private_names,dao_game.private_actions to dao_cloud_runtime;
grant insert(code,quick,phase),update(phase,state,deadline,started_at) on dao_game.private_rooms to dao_cloud_runtime;
grant insert,update(active) on dao_game.private_seats to dao_cloud_runtime;
grant insert,update(name) on dao_game.private_names to dao_cloud_runtime;
grant insert on dao_game.private_actions to dao_cloud_runtime;

create view dao_game.cloud_own_results with (security_barrier=true) as
 select * from dao_game.player_results where player=(select auth.uid()) and mode='private';
grant select on dao_game.cloud_own_results,dao_game.stone_wallets,dao_game.stone_rewards to dao_cloud_runtime;
create policy cloud_read_wallet on dao_game.stone_wallets for select to dao_cloud_runtime using(player=(select auth.uid()));
create policy cloud_read_rewards on dao_game.stone_rewards for select to dao_cloud_runtime using(player=(select auth.uid()));

commit;
