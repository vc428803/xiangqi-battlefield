import {useStore} from 'zustand'
import {useCallback,useEffect} from 'react'
import {account} from '../../lib/supabase/account'
import {characterNumber,lifeDate} from './worldSession'
import {LifeRecord} from './LifeRecord'
import {useWorldCandidacy} from './useWorldCandidacy'
import './incarnation.css'

export default function IncarnationGate(){
 const session=useStore(account.store,state=>state.incarnation)
 const id=useStore(account.store,state=>state.id)
 const initial=session&&session.status!=='inhabiting'&&session.status!=='returning'?session:null
 const candidate=useWorldCandidacy(id,initial)
 const arrive=useCallback(()=>{void account.finishIncarnation();location.hash='world'},[])
 useEffect(()=>{
  if(session?.status!=='inhabiting'||!session.reveal)return
  const timer=setTimeout(arrive,6000)
  return ()=>clearTimeout(timer)
 },[arrive,session])
 if(!session)return null
 const status=candidate.status
 if(status?.status==='offered'){
  return <main className="incarnation-void">
   <section className="incarnation-return incarnation-offer" aria-labelledby="incarnation-title">
    <span className="incarnation-offer-seal" aria-hidden="true">輪</span>
    <h1 id="incarnation-title">可進入轉生</h1>
    <p>宿主保留至 <time dateTime={status.claimBy}>{lifeDate(status.claimBy)}</time>（台灣時間）。</p>
    <button type="button" onClick={()=>void account.beginAssignedIncarnation(status.offerId)}>進入轉生</button>
    {candidate.error&&<p role="alert">暫時無法確認候補狀態。</p>}
    <div className="incarnation-navigation"><button type="button" onClick={()=>void account.logout()}>登出</button></div>
   </section>
  </main>
 }
 if(session.status==='inhabiting'){
  const {character,life}=session
  return <main className="incarnation-void">
   <div className="incarnation-stars" aria-hidden="true"/>
   <section className="incarnation-arrival" aria-labelledby="incarnation-title">
    <div className="incarnation-orb" aria-hidden="true"><img src={'/avatars/'+character.appearance+'.svg'} alt="" width={104} height={104}/></div>
    <h1 id="incarnation-title">{character.name}</h1>
    <p>世界角色 {characterNumber(character.number)} · 第 {life.generation} 次轉生</p>
    <button type="button" onClick={arrive}>略過動畫並進入世界</button>
   </section>
  </main>
 }
 return <main className="incarnation-void">
  <section className="incarnation-return" aria-labelledby="incarnation-title">
   {session.status==='returning'?<>
    <h1 id="incarnation-title">你的上一世已經結束</h1>
    <h2>{session.previous.character.name} <small>{characterNumber(session.previous.character.number)}</small></h2>
    <LifeRecord life={session.previous}/>
    <button type="button" onClick={()=>void account.rebirth()}>再次轉生</button>
   </>:status?.status==='offer-expired'?<>
    <h1 id="incarnation-title">宿主保留已到期</h1>
    <p>宿主已釋回。你可以重新加入候補，從隊尾開始等候。</p>
    <button type="button" onClick={()=>void account.rebirth()}>重新加入候補</button>
   </>:status?.status==='claimed'?<>
    <h1 id="incarnation-title">宿主已領取</h1>
    <button type="button" onClick={()=>void account.retry()}>恢復宿主身分</button>
   </>:status?.status==='waiting'&&<>
    <h1 id="incarnation-title">等候新的宿主</h1>
    <p>目前候補順位第 <strong>{status.position}</strong> 位。</p>
    <button type="button" onClick={candidate.refresh}>確認候補狀態</button>
    {candidate.error&&<p role="alert">暫時無法確認候補狀態。</p>}
   </>}
   <div className="incarnation-navigation">
    <a href="#world-roster">查看輪迴名冊</a>
    <button type="button" onClick={()=>void account.logout()}>登出</button>
   </div>
  </section>
 </main>
}
