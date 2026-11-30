
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
export const activationFile=resolve('.local-ai/pvp/postgres-cutover.json')
export function gameSession(file=activationFile){
 try{
  const {session}=JSON.parse(readFileSync(file,'utf8'))
  if(!/^session-[A-Za-z0-9]+$/.test(session))throw Error('Invalid local game cutover record')
  return session
 }catch(error){if(error.code==='ENOENT')return null;throw Error('無法讀取有效的本機 PostgreSQL 切換紀錄')}
}
