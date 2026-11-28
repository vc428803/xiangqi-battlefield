begin;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
insert into public.profiles(id,display_name) values (auth.uid(),'玄竹');
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
insert into public.profiles(id,display_name) values (auth.uid(),'青泉');
do $$ begin
 if (select count(*) from public.profiles)<>1 then raise exception 'profile visibility'; end if;
 update public.profiles set display_name='青嵐' where id=auth.uid();
 if not found then raise exception 'own edit'; end if;
 update public.profiles set display_name='青松' where id='00000000-0000-0000-0000-000000000002';
 if found then raise exception 'cross-account edit'; end if;
 begin insert into public.profiles(id,display_name) values ('00000000-0000-0000-0000-000000000099','松柏'); raise exception 'identity check'; exception when insufficient_privilege then null; end;
 begin update public.profiles set display_name='a@b'; raise exception 'name constraint'; exception when check_violation then null; end;
 begin insert into public.profiles(id,display_name) values(auth.uid(),'重入'); raise exception 'duplicate'; exception when unique_violation then null; end;
 begin update public.sect_members set role='LEADER'; raise exception 'role write'; exception when insufficient_privilege then null; end;
 begin update public.territories set owner_sect_id=null; raise exception 'territory write'; exception when insufficient_privilege then null; end;
 begin update public.battles set status='COMPLETED'; raise exception 'battle write'; exception when insufficient_privilege then null; end;
 begin insert into public.audit_logs(action,target_type,target_id) values ('a','b','c'); raise exception 'audit write'; exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into public.sects(id,name,emblem,faction_color,founder_id) values
 ('10000000-0000-0000-0000-000000000001','青竹門','竹','#326655','00000000-0000-0000-0000-000000000001');
insert into public.sect_members(sect_id,user_id,role,membership_status)
 select id,founder_id,'LEADER','ACTIVE' from public.sects;
do $$ begin
 begin insert into public.sect_members(sect_id,user_id,role,membership_status) select id,founder_id,'MEMBER','ACTIVE' from public.sects;
 raise exception 'active membership uniqueness'; exception when unique_violation then null; end;
end $$;
set local role anon;
do $$ begin
 if (select count(*) from public.mountains)<>104 or (select count(*) from public.territories where owner_sect_id is null)<>104 then raise exception 'catalog mismatch';end if;
 if (select member_count from public.sect_directory)<>1 then raise exception 'roster count';end if;
 begin perform id from public.profiles; raise exception 'guest profile access'; exception when insufficient_privilege then null; end;
end $$;
rollback;
