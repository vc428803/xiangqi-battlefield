-- Dedicated temporary cluster only. No production windows, limits or distribution policy are implied.
do $$ begin
 for i in 1..5000 loop
  perform set_config('request.jwt.claim.sub',fixture_player(i)::text,true);
  insert into profiles(id,display_name) values(auth.uid(),'測試弟子') on conflict do nothing;
 end loop;
end $$;
create function test_pool(n integer) returns uuid language sql immutable as $$select md5('resource-pool-'||n)::uuid$$;
create function test_peak(n integer) returns text language sql stable as $$
 select mountain_id from territories where territory_type='RESOURCE_ZONE' order by mountain_id offset n-1 limit 1
$$;
create procedure test_open(n integer,peak integer) language sql as $$
 insert into dao_peak.pools(id,mountain,day,opens,closes,draw_after,expires)
 select test_pool(n),test_peak(peak),d,d::timestamp at time zone 'Asia/Taipei',e,e,e+interval '1 second'
 from (select d,((d+1)::timestamp at time zone 'Asia/Taipei')-interval '1 second' e
 from (select (current_timestamp at time zone 'Asia/Taipei')::date d) a)b
$$;
create procedure test_close(n integer) language sql as $$
 update dao_peak.pools set closes=opens+interval '1 microsecond',draw_after=opens+interval '1 microsecond' where id=test_pool(n)
$$;
create procedure test_enter(n integer,peak integer) language plpgsql as $$begin
 perform set_config('request.jwt.claim.sub',fixture_player(n)::text,true);
 perform dao_enter_peak(test_peak(peak));
end $$;
create function test_expect(ok boolean, description text) returns void language plpgsql as $$begin
 if ok is distinct from true then raise exception 'Failed: %',description; end if;
end $$;
call test_open(1,1);
do $$ begin
 begin call test_enter(1,1); raise exception 'accepted'; exception when others then
 if sqlerrm<>'Registration disabled' then raise; end if; end;
end $$;
update dao_peak.policy set enabled=true,personal_daily_limit=0;
do $$ declare h record; begin
 perform set_config('request.jwt.claim.sub',fixture_player(1)::text,true);
 for h in select mountain_id from territories where territory_type='SECT_HEADQUARTERS' loop
  begin update dao_peak.pools set mountain=h.mountain_id where id=test_pool(1);
   raise exception 'headquarters accepted'; exception when check_violation then null; end;
  begin perform dao_enter_peak(h.mountain_id);raise exception 'headquarters signup'; exception when no_data_found then null; end;
 end loop;
end $$;
call test_open(2,2);
create sequence peak_fixture_id;
