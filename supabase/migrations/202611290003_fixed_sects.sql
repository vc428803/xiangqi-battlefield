begin;
alter table public.sects alter column founder_id drop not null;
alter table public.sects add column headquarters_id text unique references public.territories(id);
alter table public.territories add column territory_type text not null default 'RESOURCE_ZONE'
 check (territory_type in ('RESOURCE_ZONE','SECT_HEADQUARTERS'));

insert into public.sects(id,name,emblem,faction_color,headquarters_id) values
 ('da000000-0000-4000-8000-000000000001','太玄劍宗','劍','#edbf72','tw-osm-3428095932'),
 ('da000000-0000-4000-8000-000000000002','天霜閣','霜','#90d5e9','tw-osm-2101224904'),
 ('da000000-0000-4000-8000-000000000003','紫霄宗','霄','#c2a5df','tw-osm-1660542386'),
 ('da000000-0000-4000-8000-000000000004','靈霧宗','霧','#9fd3ad','tw-osm-4381460215'),
 ('da000000-0000-4000-8000-000000000005','玄雷宗','雷','#dc9981','tw-osm-2299246284');
update public.territories t set territory_type='SECT_HEADQUARTERS',status='OCCUPIED',
 owner_sect_id=s.id,acquired_at=now(),version=t.version+1
 from public.sects s where s.headquarters_id=t.id and t.owner_sect_id is null;
do $$ begin
 if (select count(*) from public.territories t join public.sects s on s.headquarters_id=t.id
 and t.owner_sect_id=s.id where t.territory_type='SECT_HEADQUARTERS')<>5 then
 raise exception 'Five unclaimed headquarters required'; end if;
end $$;

create function public.dao_guard_headquarters() returns trigger language plpgsql set search_path='' as $$
begin
 if old.territory_type='SECT_HEADQUARTERS' or (tg_op='UPDATE' and new.territory_type='SECT_HEADQUARTERS') then
 raise exception 'Permanent sect headquarters' using errcode='23514'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger guard_headquarters before update or delete on public.territories
for each row execute function public.dao_guard_headquarters();
create function public.dao_guard_battle_target() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select from public.territories where id=new.territory_id and territory_type='SECT_HEADQUARTERS') then
 raise exception 'Headquarters cannot be challenged' using errcode='23514'; end if;
 return new;
end $$;
create trigger guard_battle_target before insert or update of territory_id on public.battles
for each row execute function public.dao_guard_battle_target();

create function public.dao_assign_member(player uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare chosen uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(102,5);
 select sect_id into chosen from public.sect_members where user_id=player and membership_status='ACTIVE';
 if found then return chosen; end if;
 if not exists(select from auth.identities where user_id=player and provider='google') then
 raise exception 'Google identity required' using errcode='42501'; end if;
 select s.id into strict chosen from public.sects s left join public.sect_members m
 on s.id=m.sect_id and m.membership_status='ACTIVE' where s.headquarters_id is not null
 group by s.id order by count(m.id),random() limit 1;
 insert into public.sect_members(sect_id,user_id,role,membership_status) values(chosen,player,'MEMBER','ACTIVE');
 insert into public.audit_logs(actor_user_id,action,target_type,target_id) values(player,'SECT_ASSIGNED','sect',chosen::text);
 return chosen;
end $$;
revoke all on function public.dao_assign_member(uuid) from public,anon,authenticated;

create function public.dao_profile_membership() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is distinct from new.id then raise exception 'Owner required' using errcode='42501'; end if;
 perform public.dao_assign_member(new.id);
 return new;
end $$;
revoke all on function public.dao_profile_membership() from public,anon,authenticated;
create trigger assign_new_profile after insert on public.profiles for each row execute function public.dao_profile_membership();
revoke update(display_name) on public.profiles from authenticated;

create or replace view public.sect_directory with (security_barrier=true) as
select s.id,s.name,s.description,s.emblem,s.faction_color,count(m.id)::integer member_count,
 t.id headquarters_id,t.mountain_id,p.name mountain_name,p.elevation_meters
 from public.sects s join public.territories t on t.id=s.headquarters_id
 join public.mountains p on p.id=t.mountain_id left join public.sect_members m on m.sect_id=s.id and m.membership_status='ACTIVE'
 group by s.id,t.id,p.id;

create function public.dao_guard_fixed_sect() returns trigger language plpgsql set search_path='' as $$
begin
 raise exception 'Fixed sect definition is permanent' using errcode='23514';
end $$;
create trigger guard_fixed_sect before update of id,name,headquarters_id or delete on public.sects
for each row when (old.headquarters_id is not null) execute function public.dao_guard_fixed_sect();
commit;
