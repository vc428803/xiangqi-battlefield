import {lazy,Suspense,useCallback,useEffect,useState} from 'react'
import {formatMarketDate} from './marketFormat'
import {SceneBoundary,Treasure} from './MarketBaskets'
import PeakDrawParticipants from './PeakDrawParticipants'
import type {PeakDrawResult} from './useMarket'
import {treasureCollectionHref} from './marketRoute'

const DrawScene=lazy(()=>import('./PeakDrawScene'))
const fallback=<div className="peak-draw-fallback" aria-hidden="true">籤</div>

export function PeakDrawOutcome({draw}:{draw:PeakDrawResult}){
 return <div className="peak-draw-outcome" data-winner={draw.isWinner}>
  {draw.prize&&<span className="peak-draw-prize-medallion" aria-hidden="true"><Treasure motif={draw.prize.motif}/></span>}
  <div>
   <strong>{draw.prize?.name??'得主已抽出，寶物待發放'}</strong>
   <p>{draw.isWinner
    ?draw.awardedAt?'你已中選，寶物已送入你的拍賣庫存。':'你已中選，寶物將在可發放時送入你的拍賣庫存。'
    :draw.awardedAt?'寶物已發放給中選修士。':'發放後會更新紀錄。'}</p>
  </div>
  {draw.isWinner&&draw.awardItemId&&<a className="peak-draw-treasure-link" href={treasureCollectionHref+'/'+draw.awardItemId}>
   查看我的寶物 <span aria-hidden="true">↗</span>
  </a>}
 </div>
}

export function PeakDrawReveal({draw,player}:{draw:PeakDrawResult;player:string}){
 const [revealed,setRevealed]=useState(()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false)
 const complete=useCallback(()=>setRevealed(true),[])
 useEffect(()=>{
  if(revealed)return
  const timer=setTimeout(complete,10_000)
  return ()=>clearTimeout(timer)
 },[complete,revealed])
 return <div className="peak-draw-reveal">
  {revealed?<><div role="status"><PeakDrawOutcome draw={draw}/></div>
   <PeakDrawParticipants draw={draw} player={player}/></>:<>
   <div className="peak-draw-ritual" aria-hidden="true">
    <SceneBoundary fallback={fallback}>
     <Suspense fallback={fallback}>
      <DrawScene count={draw.candidateCount??1} onFinish={complete} fallback={fallback}/>
     </Suspense>
    </SceneBoundary>
   </div>
   <p role="status">{draw.candidateCount===null?'靈籤揭曉中…':'從 '+draw.candidateCount+' 張有效靈籤中揭曉結果…'}</p>
   <button type="button" onClick={complete}>直接看結果</button>
  </>}
 </div>
}

export function PeakDrawHeading({draw}:{draw:PeakDrawResult}){
 return <>
  <h3>{draw.name} · 第 {draw.milestone} 場寶物</h3>
  <p><time dateTime={draw.drawnAt}>{formatMarketDate(draw.drawnAt)}</time>
   {draw.batch!==draw.milestone&&' · 由第 '+draw.batch+' 場抽選補發'}
   {draw.candidateCount!==null&&' · '+draw.candidateCount+' 張有效籤'}</p>
 </>
}
