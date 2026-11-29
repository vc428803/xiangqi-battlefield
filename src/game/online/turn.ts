import type {Position} from '../board'
import type {Faction} from '../pieces'
import {advanceChess,chessVersion,type ChessTurn} from './xiangqi'
export {advanceChess,startChess,chessVersion,isChessVersion} from './xiangqi'

// Only fields needed to display a persisted, pre-capture snapshot.
export interface ArchivedTurn {
 match:{ruleset_version:string;result:{winner:string}|null}
 actionSequence:number
 timeoutLoser:Faction|null
}
export type Intent={kind:'MOVE';pieceId:string;to:Position}|{kind:'RESIGN'}
export function finished(t:ArchivedTurn|ChessTurn){return Boolean(t.match.result||t.timeoutLoser)}
export function resolveTurn(t:ChessTurn,side:Faction,intent:Intent|null,now:number,limit?:number,duration?:number){
 if(t.match.ruleset_version!==chessVersion)throw Error('歷史對局僅供查閱')
 return advanceChess(t,side,intent,now,limit,duration)
}
