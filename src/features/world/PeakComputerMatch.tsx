import {useStore} from 'zustand'
import {account,type PeakStatus} from '../../lib/supabase/account'
import {useCountdown} from '../../lib/useCountdown'
import ChessPractice from '../pvp/ChessPractice'
import type {Mountain} from './catalog'
import {worldPeakHref} from './peakRoute'
import {usePeakRegistration} from './usePeakRegistration'

function SeatClock({turn,deadline}:{turn:NonNullable<PeakStatus['turn']>;deadline:number}){
 const seconds=useCountdown(deadline)
 if(seconds===0)return <span>本手時間已到，等待伺服器確認。</span>
 return <span>{turn.seat===turn.active?'輪到你行棋':'對手行棋中'} · 本手剩餘 <strong role="timer" aria-live="off">{seconds} 秒</strong></span>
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
 if(data.status==='waiting')return <p className="solo-practice-queue" role="status">已保留真人報名，抽選結果會顯示在這裡。</p>
 if(data.status==='lost')return <p className="solo-practice-queue" role="status">本輪未獲真人席位，可繼續下這場練習棋。</p>
 return null
}

export default function PeakComputerMatch({mountain}:{mountain:Mountain}){
 const playerId=useStore(account.store,state=>state.id)
 const ready=useStore(account.store,state=>state.phase==='ready')
 const rewardPlayerId=ready?playerId??undefined:undefined
 return <ChessPractice key={rewardPlayerId??'guest'} locationName={mountain.name} computer returnHref={worldPeakHref(mountain.id)}
  rewardPlayerId={rewardPlayerId}
  queueNotice={ready&&playerId&&<QueueNotice key={'peak-queue:'+playerId} mountainId={mountain.id} playerId={playerId}/>}/>
}
