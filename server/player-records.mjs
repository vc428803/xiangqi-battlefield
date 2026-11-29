const pageSize=20
const versions=new Set(['xiangqi-capture-v1','xiangqi-casual-v1','online-turn-v1'])

// Stable ordering even when both stores settle games in the same millisecond.
function newest(a,b){return b.ended-a.ended || (a.key<b.key?1:a.key>b.key?-1:0)}

export function privateRecords(db,player,version,cursor,details){
 const columns=details?`, r.started_at started, n.name opponent, null mountain,
  json_extract(r.state,'$.actionSequence') plies,
  coalesce(case when json_extract(r.state,'$.timeoutLoser') is not null then 'timeout' end,
  json_extract(r.state,'$.match.result.criterion')) reason`:''
 const joins=details?`join seats other on other.code=r.code and other.side<>me.side
  left join private_player_names n on n.player=other.player`:''
 const query=`select * from (select 'private:'||r.code as key,
  json_extract(r.state,'$.turnStartedAt') ended,
  case when json_extract(r.state,'$.timeoutLoser')=me.side then 'L'
       when json_extract(r.state,'$.timeoutLoser') in ('red','black') then 'W'
       when json_extract(r.state,'$.match.result.winner')='DRAW' then 'D'
       when lower(json_extract(r.state,'$.match.result.winner'))=me.side then 'W'
       when json_extract(r.state,'$.match.result.winner') in ('RED','BLACK') then 'L' end outcome
  ${columns} from seats me join rooms r on r.code=me.code ${joins}
  where me.player=? and r.phase='finished' and json_extract(r.state,'$.match.ruleset_version')=?)
  where outcome is not null and ended is not null ${cursor?'and (ended,key)<(?,?)':''}
  order by ended desc,key desc ${details?'limit 21':''}`
 return db.prepare(query).all(player,version,...(cursor?[cursor.ended,cursor.key]:[]))
}

export async function peakRecords(db,player,version,cursor,details){
 const columns=details?`, (extract(epoch from m.started_at)*1000)::float8 started,
  p.display_name opponent, mt.name mountain, (m.state->>'actionSequence')::int plies,m.end_reason reason`:''
 const joins=details?`join public.profiles p on p.id=case when m.red=s.player then m.black else m.red end
  join public.mountains mt on mt.id=m.mountain`:''
 const query=`select * from (select 'peak:'||m.id::text key,
  floor(extract(epoch from m.ended_at)*1000)::float8 ended,
  case when m.winner=s.player then 'W' when m.winner is null then 'D' else 'L' end outcome
  ${columns} from dao_peak.seats s join dao_peak.matches m on m.id=s.match_id ${joins}
  where s.player=$1 and m.ruleset_version=$2 and m.finished and m.ended_at is not null
  and m.end_reason is not null and (m.state->>'timeoutLoser' in ('red','black')
  or m.state#>>'{match,result,winner}' in ('RED','BLACK','DRAW'))) facts
  ${cursor?'where (ended,key)<($3::float8,$4::text)':''} order by ended desc,key desc ${details?'limit 21':''}`
 return (await db.query(query,[player,version,...(cursor?[cursor.ended,cursor.key]:[])])).rows
}

export function summarize(rows){
 let wins=0,losses=0,draws=0,streak=0,best=0
 const trend=[],step=Math.max(1,Math.ceil(rows.length/60))
 for(let i=0;i<rows.length;i++){
  const outcome=rows[rows.length-1-i].outcome
  if(outcome==='W'){wins++;streak++;best=Math.max(best,streak)}
  else{streak=0;if(outcome==='L')losses++;else draws++}
  if(i===0||(i+1)%step===0||i===rows.length-1)trend.push({games:i+1,rate:wins/(i+1)})
 }
 const windows=[10,20,50].map(limit=>{
  const sample=rows.slice(0,limit)
  return {limit,count:sample.length,rate:sample.length?sample.filter(r=>r.outcome==='W').length/sample.length:null}
 })
 return {count:rows.length,wins,losses,draws,rate:rows.length?wins/rows.length:null,streak,best,
  windows,recent:rows.slice(0,10).map(r=>r.outcome),trend}
}

export function recordsApi({authenticate,privateSource,peakSource}){
 return async(req,res,next)=>{
  const url=new URL(req.url,'http://localhost')
  if(url.pathname!=='/pvp/records')return next()
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Content-Type','application/json')
  const fail=status=>{res.statusCode=status;res.end('{}')}
  if(req.method!=='GET')return fail(405)
  const mode=url.searchParams.get('mode')??'all',version=url.searchParams.get('version')??'xiangqi-capture-v1'
  if(!['all','private','peak'].includes(mode)||!versions.has(version))return fail(400)
  const key=url.searchParams.get('key'),time=url.searchParams.get('ended')
  if((time===null)!==(key===null)||(key!==null&&(!/^(private:[0-9a-f]{16}|peak:[0-9a-f-]{36})$/.test(key)||!/^\d{1,15}$/.test(time))))return fail(400)
  const cursor=key?{key,ended:Number(time)}:null
  try{
   const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
   const user=token&&await authenticate(token)
   if(!user)return fail(401)
   const sources=[]
   if(mode!=='peak')sources.push(privateSource)
   if(mode!=='private'&&peakSource)sources.push(peakSource)
   if(!sources.length)return fail(503)
   const read=async details=>(await Promise.all(sources.map(source=>source(user.id,version,cursor,details)))).flat().sort(newest)
   const rows=await read(true),page=rows.slice(0,pageSize)
   const last=page.at(-1)
   const summary=cursor?null:summarize(rows.length<=pageSize?rows:await read(false))
   res.end(JSON.stringify({summary,page,
    partial:mode==='all'&&!peakSource,next:rows.length>pageSize?{key:last.key,ended:last.ended}:null}))
  }catch{return fail(503)}
 }
}
