import {useEffect,type ReactNode} from 'react'
import type {PeakDrawTotals,PeakStatus} from '../../lib/supabase/account'
import {useCountdown} from '../../lib/useCountdown'
import {usePeakRegistration} from './usePeakRegistration'

const drawDate=new Intl.DateTimeFormat('zh-TW',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Taipei'})
const dailyPeakLimit=10
const feedbackByStatus={waiting:'已報名，等待抽選',selected:'已入選',lost:'本輪未入選',finished:'上一場已結算',idle:''}
const fallbackOffers=new Map<string,string>()

function rememberComputerOffer(playerId:string,mountainId:string,nextDraw:string){
 const key='dao:peak-computer-offer:'+JSON.stringify([playerId,mountainId])
 if(fallbackOffers.get(key)===nextDraw)return false
 try{
  if(sessionStorage.getItem(key)===nextDraw)return false
  sessionStorage.setItem(key,nextDraw)
 }catch{fallbackOffers.set(key,nextDraw)}
 return true
}

function formatClock(seconds:number){
 const minutes=String(Math.floor(seconds/60)).padStart(2,'0')
 return minutes+':'+String(seconds%60).padStart(2,'0')
}

function DrawCountdown({deadline}:{deadline:number}){
 const seconds=useCountdown(deadline)
 return <strong role="timer" aria-label="下次抽選倒數">{formatClock(seconds)}</strong>
}

function MatchTurn({turn,offset}:{turn:NonNullable<PeakStatus['turn']>;offset:number}){
 const seconds=useCountdown(Date.parse(turn.deadline)-offset)
 const ownTurn=turn.seat===turn.active && seconds>0
 const title=seconds===0?'確認戰局中':ownTurn?'輪到你行棋':'對手行棋中'
 return <div className="peak-match-turn" data-own-turn={ownTurn}>
   <div role="status"><h4>{title}</h4></div>
   <span className="peak-match-clock-label">本手剩餘</span>
   <strong className="peak-match-clock" role="timer" aria-label="本手剩餘時間">{formatClock(seconds)}</strong>
 </div>
}

function DrawTotals({totals}:{totals:PeakDrawTotals}){
 return <dl className="peak-draw-totals" aria-label="我的此山抽選紀錄">
  <div><dt>有效報名</dt><dd>{totals.validEntries} 次</dd></div>
  <div><dt>累計未中選</dt><dd>{totals.notSelected} 次</dd></div>
  <div><dt>連續未中選</dt><dd>{totals.consecutiveNotSelected>=totals.priorityAfter
   ?`${totals.consecutiveNotSelected} 次 · 已符合優先`:`${totals.consecutiveNotSelected} / ${totals.priorityAfter} 次`}</dd></div>
  <div><dt>最近獲得席位</dt><dd>{totals.lastSelectedAt
   ?<time dateTime={totals.lastSelectedAt}>{drawDate.format(Date.parse(totals.lastSelectedAt))}</time>
   :'尚無紀錄'}</dd></div>
 </dl>
}

export interface PeakPoolProps {
 mountainId:string
 ready:boolean
 playerId?:string
 onComputerMatch?:()=>void
 renderDetails?:(poolFacts?:ReactNode)=>ReactNode
}

export function PeakPool({mountainId,ready,playerId,onComputerMatch,renderDetails}:PeakPoolProps){
 const {data,offset,busy,error,refresh,submit}=usePeakRegistration(mountainId,ready,playerId)
 const waiting=data?.status==='waiting'
 const selected=data?.status==='selected'
 const peakFull=data!==null&&data.used>=dailyPeakLimit
 const personalFull=data!==null&&data.personalLimit>0&&data.personal>=data.personalLimit
 const canPractice=Boolean(onComputerMatch&&ready&&playerId)
 const canAutoPair=canPractice&&data?.enabled&&!peakFull&&!personalFull
 const showPractice=canPractice&&(error||data?.enabled===false||(canAutoPair&&(waiting||data?.status==='lost')))

 useEffect(()=>{
  if(!canAutoPair||!onComputerMatch||!playerId||busy||error||document.hidden)return
  if(data?.status!=='waiting'||data.participants!==1||data.awaitingWorker||Date.parse(data.nextDraw)-offset<=Date.now())return
  if(rememberComputerOffer(playerId,mountainId,data.nextDraw))onComputerMatch()
 },[canAutoPair,playerId,mountainId,data,offset,busy,error,onComputerMatch])

 const feedback=data&&feedbackByStatus[data.status]
 const registrationLabel=waiting?'取消報名':!data?.enabled?'報名尚未開放':peakFull?'今日額滿':personalFull?'個人今日額滿':'報名此山'
 const ledger=data&&<div className="peak-ledger"><span>今日已成立 {data.used}/{dailyPeakLimit} 場</span><span>目前報名 {data.participants} 人</span></div>
 const personal=data&&<div className="peak-personal">{ready?'個人今日 '+data.personal+(data.personalLimit>0?' / '+data.personalLimit+' 場':' 場（不限場次）'):'請先登入並完成建角'}
   {data.status==='finished'&&data.matchId&&<> · <a href={'#peak-battle/'+data.matchId}>查看戰果</a></>}
 </div>
 const personalDraw=ready&&playerId?data?.drawTotals:undefined
 const drawTotals=personalDraw?<DrawTotals totals={personalDraw}/>:null
 const priority=personalDraw&&personalDraw.consecutiveNotSelected>=personalDraw.priorityAfter?personalDraw:null
 const retry=error&&<p className="peak-notice" role="alert">報名或狀態未確認。<button onClick={()=>void refresh()}>重新讀取</button></p>
 function openComputer(){
  if(waiting&&playerId&&!data.awaitingWorker)rememberComputerOffer(playerId,mountainId,data.nextDraw)
  onComputerMatch?.()
 }
 if(selected&&data.matchId){
  const facts=<>{ledger}{personal}{drawTotals}</>
  return <>
   <section aria-label="個人資源戰" className="peak-match-entry">
    <div className="peak-match-status">{data.turn&&<span className="peak-seat" data-seat={data.turn.seat}>{data.turn.seat==='red'?'紅方':'黑方'}</span>}已入選</div>
    {data.turn&&!error?<MatchTurn turn={data.turn} offset={offset}/>:<p className="peak-match-pending" role="status">進入棋盤查看戰局</p>}
    <a className="peak-primary peak-match-enter" href={'#peak-battle/'+data.matchId}>進入棋盤 <span aria-hidden="true">→</span></a>
    {retry}
   </section>
   {renderDetails ? renderDetails(facts) : facts}
  </>
 }
 return <><section aria-label="個人資源戰" className="peak-pool">{data&&<>
   <div className="peak-stats">
     <div><span>今日剩餘</span><strong>{dailyPeakLimit-data.used}<small>場</small></strong></div>
     <div><span>下次抽選</span><DrawCountdown deadline={Date.parse(data.nextDraw)-offset}/></div>
   </div>
   <div className="peak-quota" aria-hidden="true">{Array.from({length:dailyPeakLimit},(_,i)=><i key={i} className={i<data.used?'used':undefined}/>)}</div>
   {ledger}
   {feedback&&<p className="peak-notice peak-registration-status" data-status={data.status} role="status">{feedback}</p>}
   <button className="peak-primary" disabled={!ready||!data.enabled||busy||selected||(!waiting&&(peakFull||personalFull))}
    aria-label={waiting?'取消報名':'報名此山個人資源戰'} onClick={()=>void submit(waiting)}>{registrationLabel}</button>
   {!showPractice&&canAutoPair&&
    <p className="peak-notice">若此山暫無其他玩家，將先開啟電腦局並保留報名。</p>}
   {priority&&data.enabled&&!peakFull&&!personalFull&&<div className="peak-priority">
    <strong>{waiting?'本輪具優先抽選資格':'下輪具優先抽選資格'}</strong>
    <small>此山連續未入選 {priority.consecutiveNotSelected} 次，席位依封池結果確認。</small>
   </div>}
   {personal}
   {drawTotals&&<details className="peak-draw-disclosure"><summary>查看我的抽選紀錄</summary>{drawTotals}</details>}
 </>}{!data&&!error&&<p className="peak-notice">讀取山峰名額中…</p>}{retry}
 {showPractice&&<div className="peak-practice">
  <button type="button" className="challenge" disabled={busy} onClick={openComputer}>先下電腦局 <span aria-hidden="true">↗</span></button>
  {waiting&&!error?<small>保留真人報名</small>:<small>電腦局不占真人場次</small>}
 </div>}</section>{renderDetails?.()}</>
}
