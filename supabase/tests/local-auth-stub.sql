-- Only for the throwaway PostgreSQL cluster created by test-postgres.mjs.
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key, email text, raw_app_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to authenticated;

create table auth.identities(user_id uuid references auth.users,provider text);
