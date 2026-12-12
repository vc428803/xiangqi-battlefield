import {respondIfLimited} from './auth.mjs'
import {hostTraffic} from './traffic.mjs'
const balanceSql='coalesce((select balance from dao_game.stone_wallets where player=$1),0)::text'
const matchIds={private:/^[a-f0-9]{16}$/,peak:/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/}

export async function readStones(pool,player,params,computer=false){
 if(params.has('mode')){
  const {rows:[row]}=await pool.query(`select ${balanceSql} balance,
   (select amount from dao_game.stone_rewards where player=$1 and mode=$2 and match_id=$3) amount`,
   [player,params.get('mode'),params.get('match')])
  return row
 }
 if(!params.has('history'))return (await pool.query('select '+balanceSql+' balance',[player])).rows[0]
 const before=params.get('before')
 const filter=`where player=$1 ${before?'and id < $2::bigint':''} order by id desc limit 21`
 const standard=`select id,mode,match_id,amount,awarded_at from dao_game.stone_rewards ${filter}`
 // Both ledgers allocate IDs from the existing sequence, so one cursor spans both.
 const page=computer?`(${standard}) union all
  (select id,'computer' as mode,match_id::text,amount,awarded_at from dao_game.computer_stone_rewards ${filter})
   order by id desc limit 21`:standard
 const {rows:[row]}=await pool.query(`with page as (${page})
  select ${balanceSql} balance, coalesce((select jsonb_agg(jsonb_build_object(
   'id',id::text,'mode',mode,'matchId',match_id,'amount',amount,'at',awarded_at) order by id desc)
   from page),'[]') entries`,before?[player,before]:[player])
 const entries=row.entries.slice(0,20)
 return {balance:row.balance,entries,next:row.entries.length>20?entries.at(-1).id:null}
}

export function stonesApi(authenticate,pool,read=readStones){
 const traffic=hostTraffic(authenticate)
 return async(req,res,next)=>{
  if(req.url?.split('?',1)[0]!=='/pvp/stones')return next()
  res.setHeader('Content-Type','application/json')
  res.setHeader('Cache-Control','private, no-store')
  function fail(status,code){res.statusCode=status;res.end(JSON.stringify(code?{code}:{}))}
  if(req.method!=='GET')return fail(405)
  const params=new URL(req.url,'http://localhost').searchParams
  const mode=params.get('mode'),before=params.get('before')
  const balance=params.size===0
  const receipt=params.size===2&&Object.hasOwn(matchIds,mode)&&matchIds[mode].test(params.get('match')??'')
  const history=params.get('history')==='1'&&((params.size===1&&before===null)||
    (params.size===2&&/^[1-9]\d{0,18}$/.test(before??'')&&BigInt(before)<=9223372036854775807n))
  if(!balance&&!receipt&&!history)return fail(400)
  const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
  if(!token)return fail(401)
  let release
  try{
   release=traffic.http(req,'read')
   const user=await authenticate(token,'http')
   if(!user)return fail(401)
   if(!pool)return fail(503,'STONES_NOT_ENABLED')
   traffic.player(user.id,'read')
   res.end(JSON.stringify(await read(pool,user.id,params)))
  }catch(error){if(!respondIfLimited(res,error))fail(503,error?.code==='42P01'?'STONES_NOT_ENABLED':undefined)}
  finally{release?.()}
 }
}
