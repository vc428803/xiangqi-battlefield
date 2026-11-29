begin;
select set_config('request.jwt.claim.sub',public.fixture_player(:client_id + 1)::text,true);
set local role authenticated;
insert into public.profiles(id,display_name) values(auth.uid(),'並行弟子') on conflict(id) do nothing;
commit;
