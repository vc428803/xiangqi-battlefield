// Same-origin adapter for the isolated acceptance database. Authentication remains with Tokyo.
export function peakApi(db,authenticate){
 return async (req,res,next)=>{
  const match=/^\/peak-api\/(status|enter|cancel)\/([a-zA-Z0-9_-]{1,100})$/.exec(req.url??'')
  if(!match)return next()
  const [,op,mountain]=match
  res.setHeader('Cache-Control','no-store')
  if(req.method!==(op==='status'?'GET':'POST')){res.statusCode=405;res.end();return}
  if(req.headers['transfer-encoding']||Number(req.headers['content-length']??0)!==0){res.statusCode=400;res.end();return}
  try{
   const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]
   const user=token?await authenticate(token):null
   if((token||op!=='status')&&!user){res.statusCode=401;res.end();return}
   const client=await db.connect()
   try{
    await client.query('begin')
    if(user){
     await client.query("select set_config('request.jwt.claim.sub',$1,true)",[user.id])
     // Only the dedicated local acceptance cluster has this function. Source ID and name
     // were checked against Tokyo Auth and the owner's profile, never taken from the request.
     if(op==='enter')await client.query('select dao_acceptance.mirror_verified_player($1,$2)',[user.id,user.name])
    }
    await client.query(user?'set local role authenticated':'set local role anon')
    const fn={status:'dao_peak_status',enter:'dao_enter_peak',cancel:'dao_cancel_peak'}[op]
    const {rows}=await client.query('select public.'+fn+'($1) as result',[mountain])
    await client.query('commit')
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify(rows[0].result))
   }catch(error){await client.query('rollback');throw error}finally{client.release()}
  }catch{res.statusCode=409;res.end('無法確認山峰狀態或資格')}
 }
}
