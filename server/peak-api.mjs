import {respondIfLimited} from './auth.mjs'
import {hostTraffic} from './traffic.mjs'
import {withTransaction} from './transaction.mjs'

const peakProcedures={status:'dao_peak_status',enter:'dao_enter_peak',cancel:'dao_cancel_peak'}

// The HTTP adapter resolves the identity before entering this transaction.
export async function peakOperation(db,user,op,mountain){
 return withTransaction(db, async client=>{
  if(user){
   await client.query("select set_config('request.jwt.claim.sub',$1,true)",[user.id])
   if(op==='enter')await client.query('select dao_acceptance.mirror_verified_player($1,$2)',[user.id,user.name])
  }
  await client.query(user?'set local role authenticated':'set local role anon')
  const fn=peakProcedures[op]
  const {rows}=await client.query('select public.'+fn+'($1) as result',[mountain])
  const result=rows[0].result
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

// Same-origin adapter for the isolated acceptance database. Authentication remains with Tokyo.
export function peakApi(db,authenticate,entryCommitted){
 const traffic=hostTraffic(authenticate)
 const publicReads=new Map()
 function readPublicStatus(mountain){
  if(!publicReads.has(mountain)){
   publicReads.set(mountain,peakOperation(db,null,'status',mountain).finally(()=>publicReads.delete(mountain)))
  }
  return publicReads.get(mountain)
 }
 return async (req,res,next)=>{
  const match=/^\/peak-api\/(status|enter|cancel)\/([a-zA-Z0-9_-]{1,100})$/.exec(req.url??'')
  if(!match)return next()
  const [,op,mountain]=match
  res.setHeader('Cache-Control','no-store')
  if(req.method!==(op==='status'?'GET':'POST')){res.statusCode=405;res.end();return}
  if(req.headers['transfer-encoding']||Number(req.headers['content-length']??0)!==0){res.statusCode=400;res.end();return}
  const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
  if(!token&&(req.headers.authorization!==undefined||op!=='status')){res.statusCode=401;res.end();return}
  const lane=op==='status'?'read':'write'
  let release
  try{
   release=traffic.http(req,lane)
   const user=token?await authenticate(token,'http'):null
   if(token&&!user){res.statusCode=401;res.end();return}
   if(user)traffic.player(user.id,lane)
   const result=await (op==='status'&&!user?readPublicStatus(mountain):peakOperation(db,user,op,mountain))
   if(op==='enter')entryCommitted?.()
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result))
  }catch(error){
   if(respondIfLimited(res,error))return
   res.statusCode=409
   res.end('無法確認山峰狀態或資格')
  }finally{release?.()}
 }
}
