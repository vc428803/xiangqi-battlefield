-- Only on the isolated test server. Use throwaway Auth fixtures with no login credentials.
create function public.fixture_player(n int) returns uuid language sql immutable as $$
 select md5('fixed-sect-local-'||n)::uuid
$$;
insert into dao_test_access.approved_emails select n||'@example.invalid' from generate_series(1,5002) n;
insert into auth.users select fixture_player(n), n||'@example.invalid','{"provider":"google"}'
 from generate_series(1,5002) n;
insert into auth.identities select id,'google' from auth.users where id<>fixture_player(5002);
begin;
do $$ declare i int; counts integer[]; begin
 for i in 1..5000 loop
  perform set_config('request.jwt.claim.sub',fixture_player(i)::text,true);
  insert into public.profiles(id,display_name) values(auth.uid(),'測試弟子');
  if i in(1,5,6,100,1000,5000) then
   select array_agg(member_count order by id) into counts from public.sect_directory;
   if cardinality(counts)<>5 or (select max(x)-min(x)>1 or sum(x)<>i from unnest(counts)x) then raise exception 'Population imbalance %',counts; end if;
   raise notice '% players: %',i,counts;
  end if;
 end loop;
 perform public.dao_assign_member(auth.uid());
 if (select count(*) from public.audit_logs where action='SECT_ASSIGNED')<>5000 then raise exception 'retry audit'; end if;
 perform set_config('request.jwt.claim.sub',fixture_player(5002)::text,true);
 begin insert into public.profiles(id,display_name) values(auth.uid(),'回滾測試');
 raise exception 'unexpected profile'; exception when insufficient_privilege then null; end;
 if exists(select from public.profiles where id=auth.uid()) then raise exception 'partial profile'; end if;
end $$;
-- Inspect a representative populated database before discarding the fixtures.
analyze public.sect_members;
analyze public.profiles;
explain (analyze, buffers) select * from public.sect_directory order by id;
set local role authenticated;
select set_config('request.jwt.claim.sub',fixture_player(1)::text,true);
explain (analyze, buffers) select role from public.sect_members
 where user_id=auth.uid() and membership_status='ACTIVE';
explain (analyze, buffers) select display_name,avatar_url from public.profiles where id=auth.uid();
do $$
declare player int; affected int;
begin
 for player in 1..2 loop
  perform set_config('request.jwt.claim.sub', public.fixture_player(player)::text, true);
  if (select count(*) from public.profiles) <> 1
   or (select count(*) from public.sect_members) <> 1
   or not exists(select from public.profiles where id=auth.uid())
   or not exists(select from public.sect_members where user_id=auth.uid() and role='MEMBER')
  then raise exception 'Private player or membership visibility failed'; end if;
  update public.profiles set avatar_url=null where id=public.fixture_player(3-player);
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'Peer profile writable'; end if;
  begin
   update public.sect_members set role='MEMBER' where user_id=public.fixture_player(3-player);
   raise exception 'Peer membership writable';
  exception when insufficient_privilege then null; end;
 end loop;
end $$;
rollback;
do $$ declare h record; begin
 if (select count(*) from public.territories where territory_type='RESOURCE_ZONE' and owner_sect_id is null)<>99 then raise exception 'resource count'; end if;
 for h in select * from public.sect_directory loop
  begin update public.territories set territory_type='RESOURCE_ZONE' where id=h.headquarters_id;
  raise exception 'changed headquarters'; exception when check_violation then null; end;
  begin update public.territories set owner_sect_id=gen_random_uuid() where id=h.headquarters_id;
  raise exception 'changed owner'; exception when check_violation then null; end;
  begin insert into public.battles(territory_id) values(h.headquarters_id);
  raise exception 'battle accepted'; exception when check_violation then null; end;
 end loop;
end $$;
set role authenticated;
do $$ begin
 if has_table_privilege(current_user,'public.sects','INSERT') or has_any_column_privilege(current_user,'public.sect_members','UPDATE')
 or has_table_privilege(current_user,'public.sect_members','DELETE') or has_function_privilege(current_user,'public.dao_assign_member(uuid)','EXECUTE')
 or has_column_privilege(current_user,'public.profiles','display_name','UPDATE') then raise exception 'client privileges'; end if;
end $$;
reset role;
