import {useEffect,useId,useRef} from 'react'
import type {Faction} from '../../game/pieces'
import {PeakMatchReceipt} from '../profile/SpiritStones'
import {peakDrawHref} from '../market/peakDrawRoute'
import {worldPeakHref} from '../world/peakRoute'
import type {BoardTurn} from './useArena'
import '../../panel-frame.css'
import './match-conclusion.css'

type Result = NonNullable<BoardTurn['match']['result']>
type Outcome = 'win'|'loss'|'draw'
const titles = {win:'論道勝利',loss:'惜敗',draw:'和棋'}
const seals = {win:'勝',loss:'敗',draw:'和'}

function describeResult(result:Result|null,timeoutLoser:Faction|null,side:Faction):{outcome:Outcome;reason:string}|null {
  if(timeoutLoser) {
    return timeoutLoser===side ? {outcome:'loss',reason:'你的行棋時間已到'} : {outcome:'win',reason:'對手行棋超時'}
  }
  if(!result)return null
  const won=result.winner.toLowerCase()===side
  const reasons:Record<Result['criterion'],string>={
    'general-captured':won?'你吃掉了敵方掌門':'你的掌門遭吃',
    resignation:won?'對手已投降':'你已投降',
    repetition:'同一局面重複出現',
    'no-progress':'雙方達到無進展手數上限',
    checkmate:won?'你將死了對手':'你被將死',
    stalemate:won?'對手無棋可走':'你已無棋可走',
    'perpetual-check':'長將裁決',
  }
  return {outcome:result.winner==='DRAW'?'draw':won?'win':'loss',reason:reasons[result.criterion]}
}

interface Props {
  turn:BoardTurn
  side:Faction
  playerId:string
  peakMatch?:string
  mountain?:string
  mountainId?:string
}

export function MatchConclusion({turn,side,playerId,peakMatch,mountain,mountainId}:Props) {
  const result=describeResult(turn.match.result,turn.timeoutLoser,side)
  const dialog=useRef<HTMLDialogElement>(null)
  const heading=useRef<HTMLHeadingElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  const titleId=useId()
  const finished=result!==null
  useEffect(()=>{
    if(finished && dialog.current && !dialog.current.open){
      dialog.current.showModal()
      heading.current?.focus({preventScroll:true})
    }
  },[finished])
  if(!result)return null
  const drawHref=mountainId&&import.meta.env.VITE_MARKET_AUCTION==='enabled'?peakDrawHref(mountainId):null
  const showJourney=drawHref&&import.meta.env.VITE_WORLD_INCARNATION==='enabled'
  const won=result.outcome==='win'

  return <>
    <dialog className="match-conclusion jade-frame" ref={dialog} data-outcome={result.outcome}
      aria-labelledby={titleId} aria-describedby={titleId+'-reason'} onClose={()=>trigger.current?.focus({preventScroll:true})}>
      <div className="conclusion-content">
        <p className="conclusion-venue">{peakMatch?(mountain??'山峰對決'):'私人好友對決'} · 共 {turn.actionSequence} 手</p>
        <div className="conclusion-heading">
          <span className="conclusion-seal" aria-hidden="true">{seals[result.outcome]}</span>
          <h2 tabIndex={-1} ref={heading} id={titleId}>{titles[result.outcome]}</h2>
        </div>
        <p className="conclusion-reason" id={titleId+'-reason'}>{result.reason}</p>
        {peakMatch&&(won||showJourney)&&<div className="conclusion-receipt"><PeakMatchReceipt playerId={playerId} match={peakMatch} winner={won}/></div>}
        {!peakMatch && <p className="conclusion-record">已計入私人好友對決戰績</p>}
        <div className="conclusion-actions">
          {drawHref&&<a className="conclusion-draw-link" href={drawHref}>查看此山開獎 <span aria-hidden="true">↗</span></a>}
          <button type="button" onClick={()=>dialog.current?.close()}>留在棋盤</button>
          <a href={mountainId?worldPeakHref(mountainId):'#world'}>{mountainId?'返回此山':'返回地圖'}</a>
        </div>
      </div>
    </dialog>
    <button type="button" className="conclusion-reopen" ref={trigger} aria-haspopup="dialog"
      onClick={()=>dialog.current?.showModal()}>查看本場結果</button>
  </>
}
