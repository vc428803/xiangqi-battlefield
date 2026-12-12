import {respondIfLimited} from './auth.mjs'
import {creditComputerStone,readComputerStoneClaim} from './game-db.mjs'
import {readJsonBody} from './request-json.mjs'
import {hostTraffic,TrafficBusy} from './traffic.mjs'

const matchPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function isMove(move){
 if(!move||typeof move!=='object'||move.kind!=='MOVE'||typeof move.pieceId!=='string'||
    !/^[a-zA-Z0-9_-]{1,32}$/.test(move.pieceId)||Object.keys(move).length!==3)return false
 const {to}=move
 return to&&typeof to==='object'&&Object.keys(to).length===2&&
  Number.isInteger(to.column)&&to.column>=0&&to.column<9&&Number.isInteger(to.row)&&to.row>=0&&to.row<10
}

export function computerStonesApi({authenticate,pool,verifyWin,maxMoves,requireHost,
 lookup=readComputerStoneClaim,credit=creditComputerStone}){
 const traffic=hostTraffic(authenticate)
 let verifying=false
 return async(req,res,next)=>{
  if(req.url!=='/pvp/computer-stones')return next()
  res.setHeader('Content-Type','application/json')
  res.setHeader('Cache-Control','private, no-store')
  function send(status,body){res.statusCode=status;res.end(JSON.stringify(body))}
  if(req.method!=='POST')return send(405,{code:'METHOD_NOT_ALLOWED'})
  const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
  if(!token)return send(401,{code:'LOGIN_REQUIRED'})
  if(!pool||!verifyWin)return send(503,{code:'COMPUTER_STONES_NOT_ENABLED'})
  let release
  try{
   release=traffic.http(req,'write')
   const user=await authenticate(token,'http')
   if(!user)return send(401,{code:'LOGIN_REQUIRED'})
   traffic.player(user.id,'write')
   const body=await readJsonBody(req,24_576).catch(()=>null)
   if(!body||Object.keys(body).length!==2||typeof body.matchId!=='string'||!matchPattern.test(body.matchId)||
      !Array.isArray(body.moves)||body.moves.length<1||body.moves.length>maxMoves||!body.moves.every(isMove)){
    return send(400,{code:'INVALID_COMPUTER_REPLAY'})
   }
   const previous=await lookup(pool,user.id,body.matchId)
   if(previous.amount!==null)return send(200,previous)
   // Keep validation bounded separately from reads and database transactions.
   if(verifying)throw new TrafficBusy(503)
   verifying=true
   try{
    if(!await verifyWin(body.moves))return send(422,{code:'COMPUTER_VICTORY_NOT_VERIFIED'})
    return send(200,await credit(pool,user.id,body.matchId,requireHost))
   }finally{verifying=false}
  }catch(error){
   if(!respondIfLimited(res,error))send(503,{code:'TRY_LATER'})
  }finally{release?.()}
 }
}
