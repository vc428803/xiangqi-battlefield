
import {DatabaseSync} from 'node:sqlite'

// Column lists are fixed by the two schemas. No file-supplied identifiers enter SQL.
const tables=[
 {source:'rooms',dest:'private_rooms',select:'rowid as ordinal,code,quick,phase,state,deadline,started_at',
  fields:'ordinal bigint,code text,quick boolean,phase text,state jsonb,deadline bigint,started_at bigint',key:['code']},
 {source:'seats',dest:'private_seats',select:'code,player,side,active',
  fields:'code text,player uuid,side text,active boolean',key:['code','player']},
 {source:'actions',dest:'private_actions',select:'code,seq,player,request,entry',
  fields:'code text,seq integer,player uuid,request text,entry jsonb',key:['code','seq']},
 {source:'private_player_names',dest:'private_names',select:'player,name',fields:'player uuid,name text',key:['player']},
]
export async function importPrivate(pool,backupPath){
 const sqlite=new DatabaseSync(backupPath,{readOnly:true})
 let client
 try{
  sqlite.exec('begin')
  if(sqlite.prepare('pragma integrity_check').get().integrity_check!=='ok'||sqlite.prepare('pragma foreign_key_check').all().length)
   throw Error('SQLite snapshot failed integrity checks')
  client=await pool.connect()
  await client.query('begin')
  await client.query('lock table '+tables.map(t=>'dao_game.'+t.dest).join(',')+' in exclusive mode')
  const counts={}
  for(const {source,dest,fields,key,select} of tables){
   const cols=fields.split(',').map(f=>f.split(' ')[0])
   const target='dao_game.'+dest
   const input='jsonb_to_recordset($1::jsonb) as input('+fields+')'
   const colList=cols.join(',')
   let batch=[],copied=0
   async function flush(){
    if(!batch.length)return
    const params=[JSON.stringify(batch)]
    await client.query('insert into '+target+' ('+colList+') select '+colList+' from '+input+' on conflict ('+key.join(',')+') do nothing',params)
    const equal=cols.map(c=>'t.'+c+' is not distinct from input.'+c).join(' and ')
    const {rowCount}=await client.query('select 1 from '+input+' where not exists(select from '+target+' t where '+equal+') limit 1',params)
    if(rowCount)throw Error('Conflicting historical data in '+dest+'; import rolled back')
    copied+=batch.length;batch=[]
   }
   const existing=sqlite.prepare('pragma table_info('+source+')').all().map(c=>c.name)
   if(!existing.length&&source==='private_player_names'){counts[source]=0;continue}
   const fieldsRead=source==='rooms'&&!existing.includes('started_at')?select.replace('started_at','null as started_at'):select
   for(const row of sqlite.prepare('select '+fieldsRead+' from '+source+' order by rowid').iterate()){
    for(const field of ['state','entry'])if(row[field]!=null)row[field]=JSON.parse(row[field])
    for(const field of ['quick','active'])if(field in row)row[field]=Boolean(row[field])
    batch.push(row)
    if(batch.length===100)await flush()
   }
   await flush()
   counts[source]=copied
  }
  // Never rewind a sequence, including when an older backup is imported twice.
  await client.query(`select setval('dao_game.private_rooms_ordinal_seq', imported.max_id, true)
   from (select max(ordinal) max_id from dao_game.private_rooms) imported, dao_game.private_rooms_ordinal_seq s
   where imported.max_id>s.last_value or (imported.max_id=s.last_value and not s.is_called)`)
  await client.query('commit')
  return counts
 }catch(error){
  if(client)await client.query('rollback')
  throw error
 }finally{client?.release();sqlite.close()}
}
