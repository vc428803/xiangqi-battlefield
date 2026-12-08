import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const playtestProject='xpdzspepqouaxtogpfhd'
const fixtureProject='isolatedcloudfixture'
const files=['auction.sql','auction-reads.sql','auction-ownership.sql','peak-treasure-drops.sql','peak-journey-read.sql']

export async function cloudMarketReleaseSql({fixture=false}={}){
 const project=fixture?fixtureProject:playtestProject
 const target=fixture?"and inet_server_addr()='127.0.0.1' and current_user='dao_cloud_fixture_admin'":''
 const sections=await Promise.all(files.map(async name=>{
  const sql=(await readFile(new URL(name,import.meta.url),'utf8')).trim()
  if(!/^begin;\s/i.test(sql)||!/[\r\n]commit;$/i.test(sql))throw Error('Expected transactional SQL in '+name)
  return sql.replace(/^begin;\s+/i,'').replace(/[\r\n]commit;$/i,'').replaceAll('dao_game_runtime','dao_cloud_runtime')
 }))
 return `begin;
set local lock_timeout='5s';
do $release$
begin
 if current_database()<>'postgres' or to_regnamespace('dao_acceptance') is not null
  or (select count(*) from dao_game.private_cloud_release)<>1
  or not exists(select from dao_game.private_cloud_release where project_ref='${project}' ${target})
  or not exists(select from pg_roles where rolname='dao_cloud_runtime')
  or to_regprocedure('dao_game.cloud_peak_operation(uuid,text,text)') is null
  or (dao_world.population()->>'total')::int is distinct from 5000 then
  raise exception 'Expected the provisioned Dao Battlefield cloud playtest database';
 end if;
end
$release$;
${sections.join('\n\n')}

revoke all on schema dao_market from public,anon,authenticated;
revoke all on all functions in schema dao_market from public,anon,authenticated;
revoke all on all tables in schema dao_market from public,anon,authenticated,dao_cloud_runtime;
do $rls$
declare item name;
begin
 for item in select tablename from pg_tables where schemaname='dao_market' loop
  execute format('alter table dao_market.%I enable row level security',item);
 end loop;
end
$rls$;
commit;
`
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 process.stdout.write(await cloudMarketReleaseSql())
}
