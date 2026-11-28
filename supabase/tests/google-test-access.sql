begin;
insert into dao_test_access.approved_emails values ('tester@example.invalid');
do $$
declare
  candidate record;
begin
  for candidate in select * from (values
    ('stranger@example.invalid', 'google'),
    ('tester@example.invalid', 'email'),
    ('tester@example.invalid', null),
    (null, 'google')
  ) as identities(email, provider)
  loop
    begin
      insert into auth.users(id,email,raw_app_meta_data)
      values (gen_random_uuid(),candidate.email,jsonb_build_object('provider',candidate.provider));
      raise exception 'Unexpectedly admitted test identity';
    exception when insufficient_privilege then
      if sqlerrm <> 'Test signup is restricted' then raise; end if;
    end;
  end loop;
  insert into auth.users(id,email,raw_app_meta_data)
  values (gen_random_uuid(),'TESTER@example.invalid','{"provider":"google"}');
  if has_schema_privilege('anon','dao_test_access','USAGE')
     or has_schema_privilege('authenticated','dao_test_access','USAGE') then
    raise exception 'Client has access to test administration';
  end if;
end;
$$;
rollback;
