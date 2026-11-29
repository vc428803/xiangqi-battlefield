select test_expect(count(*)=10 and count(distinct slot)=10 and count(distinct pool)=1,'concurrent pools share one quota')
 from dao_peak.matches where mountain=test_peak(6);
select test_expect(count(*)=20 and count(distinct player)=20,'twenty selected by ticket rather than entry order')
 from dao_peak.seats s join generate_series(201,400)i on fixture_player(i)=s.player
 where (pool=test_pool(7) and i between 281 and 300) or (pool=test_pool(8) and i between 381 and 400);
select test_expect(not exists(select from dao_peak.seats s join dao_peak.matches m on m.id=s.match_id
 left join dao_peak.entries e on e.pool=m.pool and e.player=s.player
 where m.mountain=test_peak(6) and e.player is null),'all participants entered the same peak');
do $$ declare g dao_peak.matches; begin
 select * into strict g from dao_peak.matches where mountain=test_peak(6) limit 1;
 perform set_config('request.jwt.claim.sub',g.red::text,true);
 perform test_expect((select match_id=g.id and side='red' from dao_my_peak_match()),'restore original seat');
 perform test_expect((select match_id=g.id from dao_my_peak_match()),'repeat restore without another slot');
 begin perform dao_enter_peak(test_peak(1));raise exception 'active player admitted';
 exception when others then if sqlerrm<>'Already playing' then raise;end if;end;
end $$;
-- Expired undrawn candidates cannot be selected and can be reclaimed.
call test_open(9,7);
call test_enter(450,7);
update dao_peak.pools set closes=opens+interval '1 microsecond',draw_after=opens+interval '2 microseconds',
 expires=opens+interval '3 microseconds' where id=test_pool(9);
select test_expect(dao_peak.cleanup(test_pool(9))=1,'expired pending registration cleaned');
select test_expect(not exists(select from dao_peak.matches where pool=test_pool(9)),'no quota used by expired entry');
do $$ declare g dao_peak.matches; begin
 select * into strict g from dao_peak.matches where mountain=test_peak(6) limit 1;
 perform dao_peak.finish(g.id,g.red);
 perform test_expect((select winner=g.red from dao_peak.matches where id=g.id),'personal winner');
 begin perform dao_peak.finish(g.id,g.black);raise exception 'winner overwritten';
 exception when others then if sqlerrm<>'Conflicting result' then raise;end if;end;
 update dao_peak.policy set personal_daily_limit=1;
 call test_open(10,8);
 perform set_config('request.jwt.claim.sub',g.red::text,true);
 begin perform dao_enter_peak(test_peak(8));raise exception 'daily limit bypassed';
 exception when others then if sqlerrm<>'Personal quota exhausted' then raise;end if;end;
 perform test_expect((select count(*)=99 from public.territories where owner_sect_id is null),'resource ownership preserved');
end $$;
