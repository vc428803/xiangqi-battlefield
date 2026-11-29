begin;
do $$ declare uid uuid:=gen_random_uuid(); begin
 perform set_config('request.jwt.claim.sub',uid::text,true);
 begin perform dao_acceptance.mirror_verified_player(gen_random_uuid(),'測試修士');raise exception 'other identity accepted';
 exception when others then if sqlerrm<>'Identity mismatch' then raise; end if;end;
 -- This fixture database also carries the cloud signup trigger. Only the verified
 -- local replica is exercised here, inside a rolled-back test transaction.
 alter table auth.users disable trigger dao_restrict_test_signup;
 perform dao_acceptance.mirror_verified_player(uid,'測試修士');
 perform dao_acceptance.mirror_verified_player(uid,'不同名稱');
 perform test_expect((select count(*)=1 from auth.identities where user_id=uid),'one identity');
 perform test_expect((select display_name='測試修士' from profiles where id=uid),'no rename on replay');
 perform test_expect(not has_schema_privilege('authenticated','dao_acceptance','usage')
 and not has_function_privilege('anon','dao_acceptance.mirror_verified_player(uuid,text)','execute'),'mirror restricted');
end $$;
rollback;
