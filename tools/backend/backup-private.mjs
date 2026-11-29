
import {DatabaseSync,backup} from 'node:sqlite'
import {mkdirSync,mkdtempSync,copyFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

function inspect(path){
 const db=new DatabaseSync(path,{readOnly:true})
 try{
  assert.equal(db.prepare('pragma integrity_check').get().integrity_check,'ok')
  assert.deepEqual(db.prepare('pragma foreign_key_check').all(),[])
  return Object.fromEntries(['rooms','seats','actions','private_player_names'].filter(name=>db.prepare("select 1 from sqlite_master where type='table' and name=?").get(name)).map(table=>{
   const hash=createHash('sha256')
   let rows=0
   for(const record of db.prepare('select * from '+table+' order by rowid').iterate()){
    hash.update(JSON.stringify(record)+'\n');rows++
   }
   return [table,{rows,sha256:hash.digest('hex')}]
  }))
 }finally{db.close()}
}

export async function backupPrivate(){
 const root=resolve('.local-ai/database-backups')
 mkdirSync(root,{recursive:true})
 const dest=mkdtempSync(join(root,'private-'))
 const file=join(dest,'matches.sqlite')
 const source=new DatabaseSync(resolve('.local-ai/pvp/matches.sqlite'),{readOnly:true})
 try{await backup(source,file)}finally{source.close()}
 const manifest=inspect(file)
 const restored=join(dest,'restore-check.sqlite')
 copyFileSync(file,restored)
 assert.deepEqual(inspect(restored),manifest)
 return {backup:file,restored,manifest}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)console.log(await backupPrivate())
