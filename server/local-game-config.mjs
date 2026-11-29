
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
export const activationFile=resolve('.local-ai/pvp/postgres-cutover.json')
export function gameSession(){
 try{
  const {session}=JSON.parse(readFileSync(activationFile,'utf8'))
  if(!/^session-[A-Za-z0-9]+$/.test(session))throw Error('Invalid local game cutover record')
  return session
 }catch(error){if(error.code==='ENOENT')return null;throw error}
}
