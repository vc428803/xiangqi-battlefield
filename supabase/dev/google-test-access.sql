-- Apply once to the private OAuth test project, with new signups disabled.
create schema dao_test_access;
revoke all on schema dao_test_access from public, anon, authenticated;
create table dao_test_access.approved_emails (
  email text primary key check (email <> '' and email = lower(btrim(email)))
);
alter table dao_test_access.approved_emails enable row level security;
revoke all on dao_test_access.approved_emails from public, anon, authenticated;

create function dao_test_access.require_approved_google_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- app_metadata comes from Auth. Never trust editable raw_user_meta_data.
  if (new.raw_app_meta_data ->> 'provider') is distinct from 'google'
     or not exists (
       select 1 from dao_test_access.approved_emails a where a.email = lower(new.email)
     ) then
    raise exception using errcode = '42501', message = 'Test signup is restricted';
  end if;
  return new;
end;
$$;
revoke all on function dao_test_access.require_approved_google_user() from public, anon, authenticated;
create trigger dao_restrict_test_signup before insert on auth.users
for each row execute function dao_test_access.require_approved_google_user();
