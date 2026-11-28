create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check (char_length(display_name) between 2 and 16 and display_name collate "C" !~ '[^A-Za-z0-9一-鿿]'),
 avatar_url text check (avatar_url in ('/avatars/jade.svg','/avatars/peak.svg')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.sects (
 id uuid primary key default gen_random_uuid(), name text not null unique check (name=btrim(name) and char_length(name) between 2 and 32),
 description text not null default '', emblem text not null, faction_color text not null check (faction_color ~ '^#[0-9a-fA-F]{6}$'),
 founder_id uuid not null references public.profiles, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index sect_name_folded on public.sects(lower(name));
create table public.sect_members (
 id uuid primary key default gen_random_uuid(), sect_id uuid not null references public.sects,
 user_id uuid not null references public.profiles, role text not null check (role in ('LEADER','ELDER','MEMBER')),
 joined_at timestamptz not null default now(), membership_status text not null check (membership_status in ('ACTIVE','LEFT'))
);
create unique index one_active_sect on public.sect_members(user_id) where membership_status='ACTIVE';
create index active_roster on public.sect_members(sect_id) where membership_status='ACTIVE';
create table public.mountains (
 id text primary key, name text not null, aliases text[] not null, elevation_meters numeric not null,
 latitude double precision not null check (latitude between -90 and 90), longitude double precision not null check (longitude between -180 and 180),
 mountain_range text not null, administrative_areas text[] not null, elevation_rank integer unique check (elevation_rank between 1 and 100),
 source text not null, verification_status text not null, attribution text not null
);
create table public.territories (
 id text primary key, mountain_id text not null unique references public.mountains, owner_sect_id uuid references public.sects,
 status text not null check (status in ('UNCLAIMED','OCCUPIED')), version integer not null default 1 check(version>0),
 acquired_at timestamptz, updated_at timestamptz not null default now(),
 check ((status='UNCLAIMED' and owner_sect_id is null and acquired_at is null) or
        (status='OCCUPIED' and owner_sect_id is not null and acquired_at is not null))
);
create index territory_owner on public.territories(owner_sect_id);
create table public.battles (
 id uuid primary key default gen_random_uuid(), territory_id text not null references public.territories,
 attacking_sect_id uuid not null references public.sects, defending_sect_id uuid references public.sects,
 attacking_user_id uuid not null references public.profiles, defending_user_id uuid references public.profiles,
 status text not null check(status in ('PENDING','ACTIVE','COMPLETED','CANCELLED')),
 round_number integer not null default 1 check(round_number>0), ruleset_version text not null,
 state_version integer not null default 1 check(state_version>0), created_at timestamptz not null default now(), completed_at timestamptz
);
create index battle_territory on public.battles(territory_id, created_at desc);
create table public.audit_logs (
 id bigint generated always as identity primary key, actor_user_id uuid references auth.users on delete set null,
 action text not null, target_type text not null, target_id text not null, created_at timestamptz not null default now()
);

create function public.dao_touch_timestamp() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end $$;
revoke all on function public.dao_touch_timestamp() from public,anon,authenticated;
create trigger touch_profile before update on public.profiles for each row execute function public.dao_touch_timestamp();
create trigger touch_sect before update on public.sects for each row execute function public.dao_touch_timestamp();
create trigger touch_territory before update on public.territories for each row execute function public.dao_touch_timestamp();

alter table public.profiles enable row level security;
alter table public.sects enable row level security;
alter table public.sect_members enable row level security;
alter table public.mountains enable row level security;
alter table public.territories enable row level security;
alter table public.battles enable row level security;
alter table public.audit_logs enable row level security;
revoke all on public.profiles,public.sects,public.sect_members,public.mountains,public.territories,public.battles,public.audit_logs from public,anon,authenticated;
grant select on public.mountains,public.territories to anon,authenticated;
grant select(id,name,description,emblem,faction_color) on public.sects to anon,authenticated;
grant select on public.profiles,public.sect_members to authenticated;
grant insert(id,display_name,avatar_url),update(display_name,avatar_url) on public.profiles to authenticated;
create policy own_profile_read on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy own_profile_create on public.profiles for insert to authenticated with check(id=(select auth.uid()));
create policy own_profile_edit on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy own_membership on public.sect_members for select to authenticated using(user_id=(select auth.uid()));
create policy read_sects on public.sects for select to anon,authenticated using(true);
create policy read_mountains on public.mountains for select to anon,authenticated using(true);
create policy read_territories on public.territories for select to anon,authenticated using(true);

-- Owner-executed view intentionally exposes only public sect fields and an aggregate.
create view public.sect_directory with (security_barrier=true) as
 select s.id,s.name,s.description,s.emblem,s.faction_color,count(m.id)::integer as member_count
 from public.sects s left join public.sect_members m on m.sect_id=s.id and m.membership_status='ACTIVE'
 group by s.id;
revoke all on public.sect_directory from public,anon,authenticated;
grant select on public.sect_directory to anon,authenticated;
