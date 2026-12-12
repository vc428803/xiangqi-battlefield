import {useStore} from 'zustand'
import {account,type PeakStatus} from '../../lib/supabase/account'
import {useCountdown} from '../../lib/useCountdown'
import ChessPractice from '../pvp/ChessPractice'
import type {Mountain} from './catalog'
import {worldPeakHref} from './peakRoute'
import {usePeakRegistration} from './usePeakRegistration'

const rewardsEnabled=import.meta.env.VITE_COMPUTER_STONES==='enabled'

function SeatClock({turn,deadline}:{turn:NonNullable<PeakStatus['turn']>;deadline:number}){
 const seconds=useCountdown(deadline)
 if(seconds===0)return <span>本手時間已到，等待伺服器確認。</span>
 return <span>{turn.seat===turn.active?'輪到你行棋':'對手行棋中'} · 本手剩餘 <strong role="timer" aria-live="off">{seconds} 秒</strong></span>
}

const drawPending='已封池，等候本輪抽選結果。'

function QueueDrawClock({deadline}:{deadline:number}){
 const seconds=useCountdown(deadline)
 if(seconds===0)return <span role="status">{drawPending}</span>
 const minutes=String(Math.floor(seconds/60)).padStart(2,'0')
 const remainder=String(seconds%60).padStart(2,'0')
 return <span className="peak-queue-clock">抽選倒數 <strong role="timer" aria-label="真人抽選倒數" aria-live="off">{minutes}:{remainder}</strong></span>
}

function QueueNotice({mountainId,playerId}:{mountainId:string;playerId:string}){
 const {data,offset,error,refresh}=usePeakRegistration(mountainId,true,playerId,{warmArena:false})
 if(data?.status==='selected'&&data.matchId){
  const deadline=data.turn?Date.parse(data.turn.deadline)-offset:NaN
  return <section className="solo-practice-queue peak-seat-notice" aria-label="真人對局入選">
   <div className="peak-seat-notice-copy">
    <strong role="alert">真人對局已成立</strong>
    {data.turn&&Number.isFinite(deadline)?<SeatClock turn={data.turn} deadline={deadline}/>:<span>請進入棋盤查看目前回合。</span>}
   </div>
   <a href={'#peak-battle/'+data.matchId}>進入真人棋盤 <span aria-hidden="true">→</span></a>
  </section>
 }
 if(data?.status==='finished'&&data.matchId)return <p className="solo-practice-queue" role="status">
  真人對局已結算。 <a href={'#peak-battle/'+data.matchId}>查看真人戰果</a>
 </p>
 if(error)return <p className="solo-practice-queue" role="status">
  暫時無法確認真人配對。 <button type="button" onClick={()=>void refresh()}>重新確認</button>
 </p>
 if(!data)return <p className="solo-practice-queue" role="status">確認真人配對中…</p>
 if(!data.enabled)return <p className="solo-practice-queue" role="status">真人報名目前暫停，可繼續下電腦局。</p>
 if(data.status==='waiting'){
  if(data.awaitingWorker)return <p className="solo-practice-queue" role="status">{drawPending}</p>
  return <div className="solo-practice-queue peak-queue-wait">
   <span role="status">已保留真人報名 · 本輪 {data.participants} 人</span>
   <QueueDrawClock deadline={Date.parse(data.nextDraw)-offset}/>
  </div>
 }
 if(data.status==='lost')return <p className="solo-practice-queue" role="status">本輪未獲真人席位，可繼續下這場練習棋。</p>
 if(data.status==='idle')return <p className="solo-practice-queue" role="status">此山尚未報名真人對局，可繼續下電腦局。</p>
 return null
}

export default function PeakComputerMatch({mountain}:{mountain:Mountain}){
 const playerId=useStore(account.store,state=>state.phase==='ready'?state.id:null)
 return <ChessPractice key={playerId??'guest'} locationName={mountain.name} computer returnHref={worldPeakHref(mountain.id)}
  rewardPlayerId={rewardsEnabled?playerId??undefined:undefined}
  queueNotice={playerId&&<QueueNotice key={'peak-queue:'+playerId} mountainId={mountain.id} playerId={playerId}/>}/>
}
