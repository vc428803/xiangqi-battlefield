-- Exclusively for the loopback dao_peak_test database created by peak-local.mjs.
do $$ begin if current_database()<>'dao_peak_test' then raise exception 'Acceptance database only'; end if; end $$;
create schema dao_acceptance;
revoke all on schema dao_acceptance from public,authenticated,anon;
-- The staging replica requires only a verified profile and Google identity. It has no sect assignment workflow.
alter table public.profiles disable trigger assign_new_profile;
create function dao_acceptance.mirror_verified_player(uid uuid,display_name text) returns void language plpgsql set search_path='' as $$
begin
 if uid is distinct from auth.uid() then raise exception 'Identity mismatch'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 if exists(select from public.profiles where id=uid) then return; end if;
 insert into auth.users(id) values(uid);
 insert into auth.identities values(uid,'google');
 insert into public.profiles(id,display_name) values(uid,display_name);
end $$;
revoke all on function dao_acceptance.mirror_verified_player(uuid,text) from public,authenticated,anon;
update dao_peak.policy set enabled=true;
