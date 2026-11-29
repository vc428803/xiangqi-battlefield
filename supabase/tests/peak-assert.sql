select test_expect(count(*)=10 and count(distinct mountain)=1,'ten same-peak matches')
 from dao_peak.matches where pool=test_pool(1);
select test_expect(count(*)=20 and count(distinct player)=20,'twenty different entrants')
 from dao_peak.seats where pool=test_pool(1);
select test_expect(count(*)=80,'80 not selected') from dao_peak.entries e where pool=test_pool(1)
 and not exists(select from dao_peak.seats s where s.pool=e.pool and s.player=e.player);
select test_expect(count(*)=10 and count(distinct slot)=10,'5000 registrations capped') from dao_peak.matches where pool=test_pool(2);
select test_expect(count(*)=5000,'5000 distinct applicants') from dao_peak.entries where pool=test_pool(2);
select test_expect(not exists(select from dao_peak.seats group by player having count(*)>1),'active players unique across peaks');

do $$ declare g dao_peak.matches; begin
 select * into strict g from dao_peak.matches limit 1;
 begin insert into dao_peak.matches(pool,mountain,day,slot,red,black)
 values(g.pool,g.mountain,g.day,11,g.red,g.black);raise exception 'eleventh accepted';exception when check_violation then null;end;
 begin insert into dao_peak.matches(pool,mountain,day,slot,red,black)
 values(g.pool,g.mountain,g.day,1,g.red,g.red);raise exception 'self accepted';exception when check_violation then null;end;
 for g in select * from dao_peak.matches loop
  perform dao_peak.finish(g.id,g.red);perform dao_peak.finish(g.id,g.red);
 end loop;
end $$;

-- Two-entry pools force a same-sect and a cross-sect pairing independently of luck.
do $$ declare ids uuid[]; pair uuid[]; p uuid; other_id uuid; begin
 select array_agg(user_id) into ids from (select user_id from sect_members where sect_id=(select min(id::text)::uuid from sects)
 order by user_id limit 2) q;
 for n in 3..4 loop
  call test_open(n,n);
  if n=4 then select user_id into other_id from sect_members where sect_id<>(select sect_id from sect_members where user_id=ids[1]) limit 1; ids[2]:=other_id; end if;
  foreach p in array ids loop
   perform set_config('request.jwt.claim.sub',p::text,true);perform dao_enter_peak(test_peak(n));perform dao_enter_peak(test_peak(n));
  end loop;
  call test_close(n);
  perform test_expect(dao_peak.draw(test_pool(n))=1,'same/cross sect pairing');
  select array[red,black] into strict pair from dao_peak.matches where pool=test_pool(n);
  perform test_expect(pair @> ids,'exactly the registered players');
  perform dao_peak.finish((select id from dao_peak.matches where pool=test_pool(n)),null);
 end loop;
end $$;

call test_open(5,5);
do $$ begin for i in 1..12 loop call test_enter(i,5);end loop;end $$;
call test_close(5);
select test_expect(dao_peak.draw(test_pool(5))=6,'six slots consumed');
call test_open(6,5);
do $$ begin for i in 13..112 loop call test_enter(i,5);end loop;end $$;
call test_close(6);
select test_expect(dao_peak.draw(test_pool(6))=4,'only four slots remain');
select test_expect(dao_peak.draw(test_pool(6))=4,'idempotent draw');
select test_expect(count(*)=8,'eight more entrants') from dao_peak.seats where pool=test_pool(6);
select test_expect(dao_peak.cleanup(test_pool(2))=500,'bounded expiry cleanup');
select test_expect(count(*)=10,'cleanup preserves games') from dao_peak.matches where pool=test_pool(2);
select test_expect(not has_schema_privilege('authenticated','dao_peak','usage') and
 not has_function_privilege('anon','public.dao_enter_peak(text)','execute'),'private authority');

-- Force the tail of signup order to have the winning lottery tickets in a deterministic fixture.
call test_open(7,6);
do $$ begin for i in 201..300 loop call test_enter(i,6);end loop;end $$;
update dao_peak.entries e set ticket=lpad((999-i)::text,32,'0')::uuid
 from generate_series(201,300)i where pool=test_pool(7) and player=fixture_player(i);
call test_close(7);
call test_open(8,6);
do $$ begin for i in 301..400 loop call test_enter(i,6);end loop;end $$;
update dao_peak.entries e set ticket=lpad((999-i)::text,32,'0')::uuid
 from generate_series(301,400)i where pool=test_pool(8) and player=fixture_player(i);
call test_close(8);

-- No signed-in player / approved Auth identity without a profile.
do $$ declare i integer; begin
 foreach i in array array[0,5002] loop
  perform set_config('request.jwt.claim.sub',case when i=0 then '' else fixture_player(i)::text end,true);
  begin perform dao_enter_peak(test_peak(1));raise exception 'guest or incomplete player accepted';
  exception when insufficient_privilege then null;end;
 end loop;
end $$;
