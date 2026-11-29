begin;
select set_config('request.jwt.claim.sub',fixture_player(nextval('peak_fixture_id')::int)::text,true);
set local role authenticated;
select dao_enter_peak(test_peak(:peak));
commit;
