import {respondIfLimited} from './auth.mjs'
import {hostTraffic} from './traffic.mjs'
import {withTransaction} from './transaction.mjs'

const peakProcedures={status:'dao_peak_status',enter:'dao_enter_peak',cancel:'dao_cancel_peak'}

// The HTTP adapter resolves the identity before entering this transaction.
export async function peakOperation(db,user,op,mountain,requireHost,drawTotals=false){
 return withTransaction(db, async client=>{
  if(user){
   await client.query("select set_config('request.jwt.claim.sub',$1,true)",[user.id])
   if(op==='enter'){
    await requireHost?.(client,user.id)
    await client.query('select dao_acceptance.mirror_verified_player($1,$2)',[user.id,user.name])
   }
  }
  await client.query(user?'set local role authenticated':'set local role anon')
  const fn=peakProcedures[op]
  const includeTotals=drawTotals&&user&&op==='status'
  const totalsQuery=includeTotals?', public.dao_my_peak_draw_totals($1) as draw_totals':''
  const {rows:[{result,draw_totals}]}=await client.query('select public.'+fn+'($1) as result'+totalsQuery,[mountain])
  if(draw_totals)result.drawTotals=draw_totals
  if(!user||op!=='status'||result?.status!=='selected'||!result.matchId)return result

  await client.query('reset role')
  const {rows:[match]}=await client.query(`select finished, deadline,
   case when red=$2 then 'red' else 'black' end as seat, coalesce(state->>'side','red') as active
   from dao_peak.matches where id=$1 and $2 in(red,black) and mountain=$3`,[result.matchId,user.id,mountain])
  if(!match)throw Error('Unconfirmed match seat')
  if(match.finished){result.status='finished';return result}
  if(match.deadline)result.turn={seat:match.seat,active:match.active,deadline:match.deadline.toISOString()}
  return result
 })
}

export function cloudPeakOperations(db){
 const read=async(sql,params)=>(await db.query(sql,params)).rows[0].result
 return {
  operation:(user,op,mountain)=>read('select dao_game.cloud_peak_operation($1,$2,$3) as result',[user?.id??null,op,mountain]),
  waiting:()=>read('select dao_game.cloud_waiting_peaks() as result'),
 }
}

export function peakApi(db,authenticate,entryCommitted,requireHost,drawTotals=false,operations={
 operation:(user,op,mountain)=>peakOperation(db,user,op,mountain,requireHost,drawTotals),
 waiting:async()=>(await db.query('select dao_acceptance.waiting_peaks($1) as result',[Boolean(requireHost)])).rows[0].result,
}){
 const traffic=hostTraffic(authenticate)
 const publicReads=new Map()
 let waitingRead,waitingSnapshot
 function readWaitingPeaks(){
  if(waitingSnapshot?.expires>Date.now())return waitingSnapshot.result
  if(waitingRead)return waitingRead
  const pending=operations.waiting()
   .then(result=>{
    if(waitingRead===pending)waitingSnapshot={result,expires:Math.min(Date.now()+5000,Date.parse(result.nextDraw))}
    return result
   }).finally(()=>{if(waitingRead===pending)waitingRead=undefined})
  waitingRead=pending
  return pending
 }
 function readPublicStatus(mountain){
  if(!publicReads.has(mountain)){
   publicReads.set(mountain,operations.operation(null,'status',mountain).finally(()=>publicReads.delete(mountain)))
  }
  return publicReads.get(mountain)
 }
 return async (req,res,next)=>{
  const waiting=req.url==='/peak-api/waiting'
  const match=/^\/peak-api\/(status|enter|cancel)\/([a-zA-Z0-9_-]{1,100})$/.exec(req.url??'')
  if(!waiting&&!match)return next()
  const [,op,mountain]=match??[]
  const reading=waiting||op==='status'
  res.setHeader('Cache-Control','no-store')
  if(req.method!==(reading?'GET':'POST')){res.statusCode=405;res.end();return}
  if(req.headers['transfer-encoding']||Number(req.headers['content-length']??0)!==0){res.statusCode=400;res.end();return}
  const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
  if(!token&&(req.headers.authorization!==undefined||!reading)){res.statusCode=401;res.end();return}
  const lane=reading?'read':'write'
  let release
  try{
   release=traffic.http(req,lane)
   const user=token?await authenticate(token,'http'):null
   if(token&&!user){res.statusCode=401;res.end();return}
   if(user)traffic.player(user.id,lane)
   if(waiting){
    const result=await readWaitingPeaks()
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify({...result,serverTime:new Date().toISOString()}))
    return
   }
   const result=await (op==='status'&&!user?readPublicStatus(mountain):operations.operation(user,op,mountain))
   if(!reading){waitingRead=undefined;waitingSnapshot=undefined}
   if(op==='enter')entryCommitted?.()
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result))
  }catch(error){
   if(respondIfLimited(res,error))return
   res.statusCode=waiting?503:409
   res.end(waiting?'候戰山峰暫時無法讀取':'無法確認山峰狀態或資格')
  }finally{release?.()}
 }
}
