import {isValid,positions,type Position} from '../board'
import {initialPieces,type Piece,type Faction} from '../pieces'

export const legacyChessVersion='xiangqi-casual-v1'
export const chessVersion='xiangqi-capture-v1'
type ChessVersion=typeof legacyChessVersion|typeof chessVersion
export const isChessVersion=(v:unknown):v is ChessVersion=>v===legacyChessVersion||v===chessVersion
const opposite=(side:Faction):Faction=>side==='red'?'black':'red'
const same=(a:Position,b:Position)=>a.column===b.column&&a.row===b.row
export interface ChessTurn {
 match:{ruleset_version:ChessVersion;pieces:readonly Piece[];roundNumber:number;
  result:{winner:'RED'|'BLACK'|'DRAW';criterion:'general-captured'|'resignation'|'checkmate'|'stalemate'|'no-progress'|'repetition'|'perpetual-check'}|null}
 side:Faction;actionSequence:number;turnStartedAt:number;turnDeadlineAt:number
 timeoutLoser:Faction|null;timeouts:Record<Faction,number>
 history:{key:string;check:boolean}[]
 lastMove:{id:string;from:Position;to:Position;capture:string|null}|null
}
function key(pieces:readonly Piece[],side:Faction){
 const symbols={GENERAL:'k',ADVISOR:'a',ELEPHANT:'e',HORSE:'h',CHARIOT:'r',CANNON:'c',SOLDIER:'p'}
 const squares=Array<string>(90).fill('.')
 for(const p of pieces)squares[p.position.row*9+p.position.column]=p.faction==='red'?symbols[p.type].toUpperCase():symbols[p.type]
 return side[0]+squares.join('')
}
export function startChess(now:number,duration=180_000,version:ChessVersion=chessVersion):ChessTurn{
 return {match:{ruleset_version:version,pieces:initialPieces,roundNumber:1,result:null},side:'red',
  actionSequence:0,turnStartedAt:now,turnDeadlineAt:now+duration,timeoutLoser:null,timeouts:{red:0,black:0},
  history:[{key:key(initialPieces,'red'),check:false}],lastMove:null}
}
function reaches(pieces:readonly Piece[],p:Piece,to:Position){
 const from=p.position,dx=to.column-from.column,dy=to.row-from.row,x=Math.abs(dx),y=Math.abs(dy)
 if(!isValid(to)||(!x&&!y))return false
 const at=(column:number,row:number)=>pieces.find(q=>q.position.column===column&&q.position.row===row)
 const target=at(to.column,to.row)
 if(target?.faction===p.faction)return false
 const red=p.faction==='red',palace=to.column>=3&&to.column<=5&&(red?to.row>=7:to.row<=2)
 function screens(){
  let count=0
  for(let n=1;n<Math.max(x,y);n++)if(at(from.column+n*Math.sign(dx),from.row+n*Math.sign(dy)))count++
  return count
 }
 switch(p.type){
 case 'GENERAL':return (!x&&target?.type==='GENERAL'&&screens()===0)||(palace&&x+y===1)
 case 'ADVISOR':return palace&&x===1&&y===1
 case 'ELEPHANT':return x===2&&y===2&&(red?to.row>=5:to.row<=4)&&!at(from.column+dx/2,from.row+dy/2)
 case 'HORSE':return x*y===2&&!at(from.column+(x===2?Math.sign(dx):0),from.row+(y===2?Math.sign(dy):0))
 case 'CHARIOT':return (!x||!y)&&screens()===0
 case 'CANNON':return (!x||!y)&&screens()===(target?1:0)
 case 'SOLDIER':return (!x&&dy===(red?-1:1))||(!y&&x===1&&(red?from.row<=4:from.row>=5))
 }
}
export function inCheck(pieces:readonly Piece[],side:Faction){
 const general=pieces.find(p=>p.type==='GENERAL'&&p.faction===side)
 return !general||pieces.some(p=>p.faction!==side&&reaches(pieces,p,general.position))
}
function relocated(pieces:readonly Piece[],p:Piece,to:Position){
 return pieces.filter(q=>!same(q.position,to)).map(q=>q.id===p.id?{...q,position:to}:q)
}
function legal(pieces:readonly Piece[],p:Piece,to:Position){
 return reaches(pieces,p,to)&&!pieces.some(q=>q.type==='GENERAL'&&same(q.position,to))&&!inCheck(relocated(pieces,p,to),p.faction)
}
function moveRule(version:ChessVersion){return version===legacyChessVersion?legal:reaches}
export const chessTargets=(pieces:readonly Piece[],p:Piece,version:ChessVersion)=>positions.filter(to=>moveRule(version)(pieces,p,to))
export function advanceChess(t:ChessTurn,actor:Faction,intent:{kind:string;pieceId?:string;to?:Position;targetId?:string}|null,now:number,timeoutLimit=3,duration=180_000):ChessTurn{
 const version=t.match.ruleset_version
 if(!isChessVersion(version))throw Error('Unsupported chess ruleset')
 const resign=version===chessVersion&&intent?.kind==='RESIGN'
 if(t.match.result||t.timeoutLoser||(!resign&&actor!==t.side)||(intent===null)!==(now>=t.turnDeadlineAt))throw Error('目前無法行動')
 const side=opposite(actor),seq=t.actionSequence+1
 const next:ChessTurn={...t,side,actionSequence:seq,turnStartedAt:now,turnDeadlineAt:now+duration,
  match:{...t.match,roundNumber:t.match.roundNumber+Number(actor==='black')},
  timeouts:{...t.timeouts,[actor]:intent?0:t.timeouts[actor]+1},lastMove:null}
 if(!intent){
  if(next.timeouts[actor]>=timeoutLimit)next.timeoutLoser=actor
  next.history=[{key:key(t.match.pieces,side),check:false}]
  return next
 }
 if(resign){
  next.match.result={winner:side==='red'?'RED':'BLACK',criterion:'resignation'}
  return next
 }
 const p=t.match.pieces.find(q=>q.id===intent.pieceId),to=intent.to
 if(intent.kind!=='MOVE'||intent.targetId!==undefined||!to||!p||p.faction!==actor||!moveRule(version)(t.match.pieces,p,to))throw Error('不合法的象棋著法')
 const victim=t.match.pieces.find(q=>same(q.position,to)),capture=victim?.id??null
 const pieces=relocated(t.match.pieces,p,to),check=version===legacyChessVersion&&inCheck(pieces,side)
 next.match.pieces=pieces
 next.lastMove={id:p.id,from:p.position,to,capture}
 const stamp=key(pieces,side)
 next.history=[...(capture||(p.type==='SOLDIER'&&to.row!==p.position.row)?[]:t.history),{key:stamp,check}]
 const win=(s:Faction)=>s==='red'?'RED':'BLACK'
 if(version===chessVersion&&victim?.type==='GENERAL'){
  next.match.result={winner:win(actor),criterion:'general-captured'}
 }else if(version===legacyChessVersion&&!pieces.some(q=>q.faction===side&&positions.some(pos=>legal(pieces,q,pos)))){
  next.match.result={winner:win(actor),criterion:check?'checkmate':'stalemate'}
 }else{
  const repeats=next.history.flatMap((entry,index)=>entry.key===stamp?[index]:[])
  if(repeats.length>=3){
   const cycle=next.history.slice(repeats[repeats.length-3]!+1)
   const checks=(parity:number)=>cycle.every((entry,i)=>i%2!==parity||entry.check)
   const first=checks(0),second=checks(1)
   next.match.result=first===second?{winner:'DRAW',criterion:'repetition'}:
    {winner:win(first?actor:side),criterion:'perpetual-check'}
  }else if(next.history.length>120)next.match.result={winner:'DRAW',criterion:'no-progress'}
 }
 return next
}
