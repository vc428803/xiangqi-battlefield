begin;
set local lock_timeout = '5s';

-- The current inventory owner may change after settlement.
-- A listing continues to belong to the account and item recorded when it was posted.
create or replace function dao_market.keep_listing_identity()
returns trigger language plpgsql set search_path='' as $$
begin
 raise exception using errcode='23514', message='listing_identity_immutable';
end
$$;

create or replace trigger market_listing_identity
 before update of seller,item_id on dao_market.auctions
 for each row when (old.seller is distinct from new.seller or old.item_id is distinct from new.item_id)
 execute function dao_market.keep_listing_identity();

revoke all on function dao_market.keep_listing_identity() from public;
commit;
