begin;
set local lock_timeout = '5s';

create schema dao_market;
revoke all on schema dao_market from public;
grant usage on schema dao_market to dao_game_runtime;

create table dao_market.items (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null,
 name text not null check (length(name) between 1 and 60),
 motif text not null check (motif in ('jade','pearl','seal'))
);
create index market_item_owner on dao_market.items(owner,id);

create table dao_market.auctions (
 id uuid primary key default gen_random_uuid(),
 item_id uuid not null references dao_market.items(id),
 seller uuid not null,
 seller_name text not null,
 request_id uuid not null,
 starts_at timestamptz not null,
 ends_at timestamptz not null check (ends_at > starts_at),
 closed_at timestamptz,
 start_price integer not null check (start_price between 1 and 1000000000),
 winner uuid,
 bid_count integer not null default 0,
 status text not null default 'active' check (status in ('active','ended','failed')),
 unique(seller,request_id),
 check (bid_count>=0),
 check ((status='ended') = (winner is not null)),
 check ((status='active') = (closed_at is null))
);
create unique index market_item_listed on dao_market.auctions(item_id) where status='active';
create index market_due on dao_market.auctions(ends_at,id) where status='active';
create index market_catalog on dao_market.auctions((status='active') desc,starts_at desc,id desc);
create index market_seller_activity on dao_market.auctions(seller,starts_at desc,id desc);

create table dao_market.bids (
 auction_id uuid not null references dao_market.auctions(id),
 seq integer not null,
 bidder uuid not null,
 request_id uuid not null,
 amount integer not null check (amount between 1 and 1000000000),
 bid_at timestamptz not null,
 primary key(auction_id,seq),
 unique(auction_id,bidder)
);
create index market_bidder_activity on dao_market.bids(bidder,bid_at desc,auction_id desc);

-- Reserve every accepted bid until settlement so balances cannot reveal ranking.
create table dao_market.postings (
 auction_id uuid not null references dao_market.auctions(id),
 seq integer not null,
 player uuid not null references dao_game.stone_wallets(player),
 reason text not null check (reason in ('reserve','release','sale')),
 delta bigint not null check (delta <> 0),
 posted_at timestamptz not null default clock_timestamp(),
 primary key(auction_id,seq,reason)
);

create function dao_market.post(a uuid,s integer,p uuid,why text,d bigint)
returns void language plpgsql set search_path='' as $$
begin
 update dao_game.stone_wallets set balance=balance+d where player=p and balance+d>=0;
 if not found then raise exception using errcode='P0001',message='funds'; end if;
 insert into dao_market.postings(auction_id,seq,player,reason,delta) values(a,s,p,why,d);
end $$;

create function dao_market.create_listing(p uuid,n text,k uuid,i uuid,price integer,days integer)
returns uuid language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare a dao_market.auctions; t timestamptz;
begin
 if p is null or k is null or price not between 1 and 1000000000
 or price is null or (days is not null and days not between 1 and 90) then
  raise exception using errcode='P0001',message='input';
 end if;
 -- Serialize repeated requests and listing of the same item.
 perform from dao_market.items where id=i for update;
 select * into a from dao_market.auctions where seller=p and request_id=k;
 if found then
  if a.item_id<>i or a.start_price<>price or
   a.ends_at<>a.starts_at+(case when days is null then interval '2 months' else make_interval(days=>days) end) then
   raise exception using errcode='P0001',message='request';
  end if;
  return a.id;
 end if;
 if not exists(select from dao_market.items where id=i and owner=p) then
  raise exception using errcode='P0001',message='item';
 end if;
 if exists(select from dao_market.auctions where item_id=i and status='active') then
  raise exception using errcode='P0001',message='listed';
 end if;
 t:=clock_timestamp();
 insert into dao_market.auctions(item_id,seller,seller_name,request_id,starts_at,ends_at,start_price)
 values(i,p,n,k,t,t+(case when days is null then interval '2 months' else make_interval(days=>days) end),price)
 returning * into a;
 return a.id;
end $$;

create function dao_market.place_bid(p uuid,a_id uuid,k uuid,price integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare a dao_market.auctions; existing dao_market.bids; t timestamptz;
begin
 if p is null or k is null or price is null or price not between 1 and 1000000000 then
  raise exception using errcode='P0001',message='input';
 end if;
 select * into a from dao_market.auctions where id=a_id for update;
 if not found then raise exception using errcode='P0001',message='missing'; end if;
 select * into existing from dao_market.bids where auction_id=a_id and bidder=p;
 if found then
  if existing.request_id<>k then raise exception using errcode='P0001',message='already_bid'; end if;
  if price<>existing.amount then raise exception using errcode='P0001',message='request'; end if;
  return false;
 end if;
 t:=clock_timestamp();
 if a.status<>'active' or t>=a.ends_at then raise exception using errcode='P0001',message='closed'; end if;
 if a.seller=p then raise exception using errcode='P0001',message='self'; end if;
 if price<a.start_price then raise exception using errcode='P0001',message='price'; end if;
 insert into dao_game.stone_wallets(player,balance) values(p,0) on conflict do nothing;
 perform dao_market.post(a_id,a.bid_count+1,p,'reserve',-price);
 update dao_market.auctions set bid_count=a.bid_count+1 where id=a_id;
 insert into dao_market.bids(auction_id,seq,bidder,request_id,amount,bid_at)
 values(a_id,a.bid_count+1,p,k,price,t);
 return true;
end $$;

create function dao_market.settle_due()
returns setof uuid language plpgsql security definer set search_path='' as $$
declare a dao_market.auctions; winning dao_market.bids;
begin
 -- One auction per transaction keeps wallet and inventory lock duration bounded.
 select * into a from dao_market.auctions
 where status='active' and ends_at<=statement_timestamp()
 order by ends_at,id limit 1 for update skip locked;
 if not found then return; end if;
 -- The row lock assigns a monotonic sequence to every accepted bid.
 select * into winning from dao_market.bids where auction_id=a.id order by amount desc,seq limit 1;
 if found then
  update dao_market.items set owner=winning.bidder where id=a.item_id and owner=a.seller;
  if not found then raise exception 'Listed item ownership changed'; end if;
  insert into dao_game.stone_wallets(player,balance) values(a.seller,0) on conflict do nothing;
  -- Overlapping settlements take the same wallet lock order.
  perform from dao_game.stone_wallets w
   where w.player=a.seller or w.player in (
    select bidder from dao_market.bids where auction_id=a.id and bidder<>winning.bidder
   ) order by w.player for update;
  with refunds as (
   insert into dao_market.postings(auction_id,seq,player,reason,delta)
   select a.id,seq,bidder,'release',amount from dao_market.bids
   where auction_id=a.id and bidder<>winning.bidder
   returning player,delta
  )
  update dao_game.stone_wallets w set balance=w.balance+r.delta from refunds r where w.player=r.player;
  perform dao_market.post(a.id,winning.seq,a.seller,'sale',winning.amount);
 end if;
 update dao_market.auctions set closed_at=clock_timestamp(),winner=winning.bidder,
  status=case when winning.bidder is null then 'failed' else 'ended' end where id=a.id;
 return next a.id;
end $$;

create function dao_market.next_due()
returns double precision language sql security definer set search_path='' as $$
 select extract(epoch from (ends_at-clock_timestamp()))*1000
 from dao_market.auctions where status='active' order by ends_at,id limit 1
$$;

revoke all on all functions in schema dao_market from public;
grant execute on function dao_market.create_listing(uuid,text,uuid,uuid,integer,integer),
 dao_market.place_bid(uuid,uuid,uuid,integer),dao_market.next_due(),dao_market.settle_due() to dao_game_runtime;
commit;
