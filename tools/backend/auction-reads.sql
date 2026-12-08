begin;
set local lock_timeout = '5s';

create or replace function dao_market.snapshot(p uuid,selected uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('serverTime',statement_timestamp(),
  'balance',coalesce((select balance from dao_game.stone_wallets where player=p),0)::text,
  'auction',(select jsonb_build_object(
   'id',a.id,'name',i.name,'motif',i.motif,'seller',a.seller_name,'isSeller',a.seller=p,
   'status',a.status,'startsAt',a.starts_at,'endsAt',a.ends_at,'closedAt',a.closed_at,
   'startPrice',a.start_price,'bidCount',a.bid_count,
   'won',a.status='ended' and a.winner=p,
   'mine',case when a.seller<>p then receipt_bid.amount end,
   'receipt',case
    when a.status='failed' and a.seller=p then jsonb_build_object('kind','unsold')
    when posting.reason is not null then jsonb_build_object(
     'kind',case posting.reason when 'reserve' then 'won' when 'release' then 'refund' else 'sale' end,
     'amount',abs(posting.delta)::text)
   end
  ) from dao_market.auctions a
  join dao_market.items i on i.id=a.item_id
  left join dao_market.bids receipt_bid on receipt_bid.auction_id=a.id
   and receipt_bid.bidder=case when a.seller=p then a.winner else p end
  left join dao_market.postings posting on a.status='ended' and posting.auction_id=a.id
   and posting.seq=receipt_bid.seq and posting.player=p
   and posting.reason=case when a.seller=p then 'sale' when a.winner=p then 'reserve' else 'release' end
  where a.id=selected)
 )
$$;

create or replace function dao_market.catalog_snapshot(p uuid,category text,search text,after_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with candidates as materialized (
  select a.id,a.starts_at,a.status,a.start_price,i.name,i.motif
  from dao_market.auctions a join dao_market.items i on i.id=a.item_id
  where (a.status='active')=(category='active')
   and (search='' or strpos(lower(i.name),lower(search))>0)
   -- Keep the anchor usable even if that auction moves to the other category.
   and (after_id is null or (a.starts_at,a.id)<(
    select cursor.starts_at,cursor.id from dao_market.auctions cursor where cursor.id=after_id
   ))
  order by a.starts_at desc,a.id desc limit 31
 ), page as (
  select * from candidates order by starts_at desc,id desc limit 30
 )
 select jsonb_build_object(
  'serverTime',statement_timestamp(),
  'balance',coalesce((select balance from dao_game.stone_wallets where player=p),0)::text,
  'listings',coalesce(jsonb_agg(jsonb_build_object(
   'id',id,'name',name,'motif',motif,'status',status,'startPrice',start_price
  ) order by starts_at desc,id desc),'[]'::jsonb),
  'next',case when (select count(*) from candidates)>30
   then (select id from page order by starts_at,id limit 1) end
 )
 from page
$$;

create or replace function dao_market.listing_items_page(p uuid,search text,after_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with candidates as materialized (
  select i.id,i.name,i.motif
  from dao_market.items i
  where i.owner=p
   and (after_id is null or i.id>after_id)
   and (search='' or strpos(lower(i.name),lower(search))>0)
   and not exists(select from dao_market.auctions a where a.item_id=i.id and a.status='active')
  order by i.id limit 51
 ), page as (
  select * from candidates order by id limit 50
 )
 select jsonb_build_object(
  'items',coalesce(jsonb_agg(to_jsonb(page) order by id),'[]'::jsonb),
  'next',case when (select count(*) from candidates)>50
   then (select id from page order by id desc limit 1) end
 )
 from page
$$;

create index if not exists market_seller_open_due on dao_market.auctions(seller,ends_at,id) where closed_at is null;
create index if not exists market_seller_closed_recent on dao_market.auctions(seller,closed_at desc,id desc) where closed_at is not null;

create or replace function dao_market.my_auctions_page(p uuid,category text,phase text,after_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with mine as not materialized (
  select a.id,a.ends_at,a.closed_at,null::integer as seq,null::integer as amount
  from dao_market.auctions a where category='listings' and a.seller=p
  union all
  select a.id,a.ends_at,a.closed_at,b.seq,b.amount
  from dao_market.bids b join dao_market.auctions a on a.id=b.auction_id
  where category='bids' and b.bidder=p
 ), anchor as (
  -- The row remains a valid anchor when it moves out of the active list.
  select ends_at,closed_at from mine where id=after_id
 ), candidates as materialized (
  (select * from mine
   where phase='active' and closed_at is null
    and (after_id is null or (ends_at,id)>((select ends_at from anchor),after_id))
   order by ends_at,id limit 11)
  union all
  (select * from mine
   where phase='closed' and closed_at is not null
    and (after_id is null or (closed_at,id)<((select closed_at from anchor),after_id))
   order by closed_at desc,id desc limit 11)
 ), page as (
  select *,row_number() over (
   order by case when phase='active' then ends_at end,
    case when phase='active' then id end,closed_at desc,id desc
  ) as position
  from candidates order by position limit 10
 )
 select jsonb_build_object(
  'rows',coalesce(jsonb_agg(jsonb_build_object(
   'id',q.id,'name',i.name,'motif',i.motif,'endsAt',q.ends_at,'closedAt',q.closed_at,
   'status',case
    when a.status='active' and a.ends_at<=statement_timestamp() then 'settling'
    when a.status='active' and category='bids' then 'held'
    when a.status='active' then 'listed'
    when a.status='failed' then 'unsold'
    when category='listings' then 'sold'
    when a.winner=p then 'won'
    else 'refund' end,
   'amount',case when a.status='active'
    then coalesce(q.amount,a.start_price)::text
    else abs(posting.delta)::text end
  ) order by q.position),'[]'::jsonb),
  'next',case when (select count(*) from candidates)>10
   then (select id from page where position=10) end
 )
 from page q
 join dao_market.auctions a on a.id=q.id
 join dao_market.items i on i.id=a.item_id
 left join dao_market.bids winning_bid on category='listings' and a.status='ended'
  and winning_bid.auction_id=a.id and winning_bid.bidder=a.winner
 left join dao_market.postings posting on a.status='ended' and posting.auction_id=a.id
  and posting.seq=coalesce(q.seq,winning_bid.seq) and posting.player=p
  and posting.reason=case when category='listings' then 'sale' when a.winner=p then 'reserve' else 'release' end
$$;

revoke all on function dao_market.snapshot(uuid,uuid),dao_market.catalog_snapshot(uuid,text,text,uuid),
 dao_market.listing_items_page(uuid,text,uuid),dao_market.my_auctions_page(uuid,text,text,uuid) from public;
grant execute on function dao_market.snapshot(uuid,uuid),dao_market.catalog_snapshot(uuid,text,text,uuid),
 dao_market.listing_items_page(uuid,text,uuid),dao_market.my_auctions_page(uuid,text,text,uuid) to dao_game_runtime;
commit;
