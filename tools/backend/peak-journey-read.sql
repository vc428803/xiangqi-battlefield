begin;

-- Read final participation facts using the same verified account as the wallet receipt.
create or replace function dao_market.peak_journey_receipt(viewer uuid, battle uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'counted',played.match_id is not null,
  'earnedTicket',issued.player is not null,
  'renewed',coalesce(life.last_active_at=m.ended_at,false),
  'expiresAt',life.expires_at
 )
 from dao_peak.matches m
 left join dao_market.mountain_drop_matches played on played.match_id=m.id
 left join dao_market.mountain_drop_tickets issued on issued.qualified_by=played.match_id and issued.player=viewer
 left join dao_world.incarnations life on life.account=viewer and life.ended_at is null
 where viewer=auth.uid() and m.id=battle and m.finished and viewer in(m.red,m.black)
$$;

revoke all on function dao_market.peak_journey_receipt(uuid,uuid) from public,anon,authenticated;
grant execute on function dao_market.peak_journey_receipt(uuid,uuid) to dao_game_runtime;
commit;
