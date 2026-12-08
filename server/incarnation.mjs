import {respondIfLimited} from './auth.mjs'
import {hostTraffic} from './traffic.mjs'

export function worldRepository(db){
 const value=async(sql,args=[]) => (await db.query(sql,args)).rows[0]?.value
 return {
  population:()=>value('select dao_world.population() value'),
  roster:(after,term)=>value('select dao_world.roster_page($1,$2) value',[after,term]),
  history:(number,before)=>value('select dao_world.history($1,$2) value',[number,before]),
  visit:(user,purpose)=>value('select dao_world.visit($1,$2,$3) value',[user.id,user.name,purpose]),
  claim:(user,offer)=>value("select dao_world.visit_request($1,$2,'claim',$3) value",[user.id,user.name,offer]),
  seen:(id,life)=>value('select dao_world.mark_seen($1,$2) value',[id,life]),
  expire:()=>value('select dao_world.expire_due(64) value'),
  expireOffers:()=>value('select dao_world.expire_offers(64) value'),
  queueHead:()=>value('select dao_world.waiting_account() value'),
  gameName:id=>value('select dao_world.game_name($1) value',[id]),
  lease:id=>value('select dao_world.lease($1) value',[id]),
  candidacy:id=>value('select dao_world.candidacy($1) value',[id]),
 }
}

export async function requireWorldHost(client,id){
 const {rows:[{allowed}]}=await client.query('select dao_world.require_host($1) allowed',[id])
 if(!allowed)throw Error('請先完成轉生後再開始對局')
}

export function startIncarnationWorker(world,interval=30_000){
 let stopped=false,timer
 async function run(){
  let fast=false
  try{
   const expired=await world.expire()
   const expiredOffers=await world.expireOffers()
   for(let i=0;i<16&&!stopped;i++){
    const id=await world.queueHead()
    if(!id)break
    const assigned=await world.visit({id,name:null},'queue')
    if(assigned?.status==='waiting')break
    if(i===15)fast=true
   }
   if(expired===64||expiredOffers===64)fast=true
  }catch{if(!stopped)console.error('World incarnation maintenance failed')}
  if(!stopped){timer=setTimeout(()=>void run(),fast?250:interval);timer.unref()}
 }
 void run()
 return ()=>{stopped=true;clearTimeout(timer)}
}

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const positive=/^[1-9]\d{0,8}$/
function bounded(raw,max,fallback){
 if(raw===null)return fallback
 return positive.test(raw)&&Number(raw)<=max?Number(raw):undefined
}

export function incarnationApi(world,authenticate,identify=authenticate.identity??authenticate){
 const traffic=hostTraffic(authenticate)
 let census,populationRead
 async function population(){
  if(census?.until>Date.now())return census.data
  if(!populationRead)populationRead=world.population().then(data=>{
   census={data,until:Date.now()+15_000}
   return data
  }).finally(()=>{populationRead=null})
  return populationRead
 }
 return async(req,res,next)=>{
  if(!req.url?.startsWith('/world-api/'))return next()
  const path=req.url.slice('/world-api/'.length)
  const [name,query]=path.split('?')
  const params=new URLSearchParams(query)
  const history=/^character\/(\d{5})$/.exec(name)
  const ack=/^seen\/([0-9a-f-]{36})$/.exec(name)
  const claim=/^claim\/([0-9a-f-]{36})$/.exec(name)
  const write=name==='restore'||name==='rebirth'||(ack&&uuid.test(ack[1]))||(claim&&uuid.test(claim[1]))
  const send=(status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value))}
  res.setHeader('Cache-Control','no-store')
  if(path.length>250||path.split('?').length>2)return send(400,{message:'查詢格式錯誤。'})
  const lease=name==='lease'
  const candidacy=name==='candidacy'
  if(!write&&!lease&&!candidacy&&!history&&!['population','roster'].includes(name))return send(404,{message:'查無輪迴紀錄。'})
  if(req.method!==(write?'POST':'GET'))return send(405,{message:'操作方式錯誤。'})
  if(req.headers['transfer-encoding']||Number(req.headers['content-length']??0)!==0)
   return send(400,{message:'輪迴操作不接受客戶端資料。'})
  let release
  try{
   release=traffic.http(req,write?'write':'read')
   if(write||lease||candidacy){
    if(query!==undefined)return send(400,{message:'輪迴操作不接受客戶端資料。'})
    const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
    const user=token?await identify(token,'http'):null
    if(!user)return send(401,{message:'請先登入。'})
    traffic.player(user.id,write?'write':'read')
    if(lease)return send(200,{lease:await world.lease(user.id)})
    if(candidacy)return send(200,await world.candidacy(user.id))
    if(ack)return send(200,{ok:await world.seen(user.id,ack[1])})
    const status=claim?await world.claim(user,claim[1]):await world.visit(user,name)
    census=null
    return send(200,status)
   }
   if(name==='population'&&params.size===0)return send(200,await population())
   if(name==='roster'&&params.size===['after','q'].filter(key=>params.has(key)).length){
    const after=bounded(params.get('after'),5000,0),term=(params.get('q')??'').trim()
    if(after!==undefined&&term.length<=25&&!term.includes('\x00'))return send(200,await world.roster(after,term))
   }
   if(history&&params.size===Number(params.has('before'))){
    const number=Number(history[1]),before=bounded(params.get('before'),999999999,null)
    if(number>=1&&number<=5000&&before!==undefined){
     const result=await world.history(number,before)
     return send(result?200:404,result??{message:'查無輪迴紀錄。'})
    }
   }
   return send(400,{message:'查詢格式錯誤。'})
  }catch(error){
   if(!respondIfLimited(res,error))send(503,{message:'輪迴名冊暫時無法讀取，請稍後重試。'})
  }finally{release?.()}
 }
}

export const gameWithIncarnation=(authenticate,world)=>async(token,lane,source)=>{
 const user=await authenticate.identity(token,lane,source)
 if(!user)return null
 const name=await world.gameName(user.id)
 return name?{...user,name}:null
}
