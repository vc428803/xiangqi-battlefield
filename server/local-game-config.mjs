
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
export const activationFile=resolve('.local-ai/pvp/postgres-cutover.json')
export const unifiedWorldMode='world-market-acceptance'
export function worldMode(mode){
 return mode==='world-incarnation-acceptance'||mode===unifiedWorldMode
}
export function incarnationLab(project=process.cwd(),withMarket=false){
 const directory=resolve(project,'.local-ai',withMarket?'world-market-acceptance':'world-incarnation')
 return {directory,root:resolve(directory,'.local-ai/peak-acceptance'),record:resolve(directory,'active.json')}
}
export function gameFeatureFlags({mode,serve,ready,developmentPeak=false}){
 const peak=mode==='peak-acceptance'||mode==='peak-market-acceptance'||worldMode(mode)||developmentPeak
 const market=mode==='market-acceptance'||mode==='peak-market-acceptance'||mode===unifiedWorldMode
 return {
  'import.meta.env.VITE_PEAK_REGISTRATION':JSON.stringify(serve&&ready&&peak?'enabled':'closed'),
  'import.meta.env.VITE_MARKET_AUCTION':JSON.stringify(serve&&ready&&market?'enabled':'closed'),
  'import.meta.env.VITE_WORLD_INCARNATION':JSON.stringify(serve&&ready&&worldMode(mode)?'enabled':'closed'),
 }
}

export function cloudGameFeatures(env=process.env){
 const publicPlaytest=env.RENDER_EXTERNAL_URL==='https://dao-battlefield-playtest.onrender.com'
  &&env.VITE_SUPABASE_URL==='https://xpdzspepqouaxtogpfhd.supabase.co'
  &&env.IS_PULL_REQUEST!=='true'
 const world=(env.DAO_CLOUD_WORLD??(publicPlaytest?'enabled':'closed'))==='enabled'
 const peak=(env.DAO_CLOUD_PEAK??(publicPlaytest&&world?'enabled':'closed'))==='enabled'
 const market=publicPlaytest&&env.DAO_CLOUD_MARKET==='enabled'
 if(peak&&!world)throw Error('Cloud peak battles require the world roster')
 if(market&&!peak)throw Error('Cloud market requires mountain battles')
 return {world,peak,market}
}

export function cloudGameFeatureFlags({world,peak,market=false}){
 return {
  'import.meta.env.VITE_WORLD_INCARNATION':JSON.stringify(world?'enabled':'closed'),
  'import.meta.env.VITE_PEAK_REGISTRATION':JSON.stringify(peak?'enabled':'closed'),
  'import.meta.env.VITE_MARKET_AUCTION':JSON.stringify(market?'enabled':'closed'),
  'import.meta.env.VITE_COMPUTER_STONES':JSON.stringify('closed'),
 }
}
export function gameSession(file=activationFile){
 try{
  const {session}=JSON.parse(readFileSync(file,'utf8'))
  if(!/^session-[A-Za-z0-9]+$/.test(session))throw Error('Invalid local game cutover record')
  return session
 }catch(error){if(error.code==='ENOENT')return null;throw Error('無法讀取有效的本機 PostgreSQL 切換紀錄')}
}
