import {useEffect,useRef,useState} from 'react'
import {useStore} from 'zustand'
import {account,type PublicSect} from '../../lib/supabase/account'
import {avatars,validName} from '../profile/profile'
import {titles} from '../sect/membership'
import {BattleRecords} from '../profile/BattleRecords'
import {StoneBalance,StoneHistory} from '../profile/SpiritStones'
import {characterNumber,leaseText} from '../incarnation/worldSession'
import {LeaseStatus} from '../incarnation/LeaseStatus'
import {useWorldLease} from '../incarnation/useWorldLease'
import '../../panel-frame.css'
import './account.css'

interface AccountPanelProps {model?:typeof account;sect?:PublicSect;visit?:()=>void}
export function AccountPanel({model=account,sect,visit}:AccountPanelProps){
 const id=useStore(model.store,state=>state.id)
 return <AccountDialog key={id??'guest'} model={model} sect={sect} visit={visit}/>
}
function AccountDialog({model,sect,visit}:AccountPanelProps & {model:typeof account}){
 const state=useStore(model.store)
 const {id,phase,profile,membership,message,busy,incarnation}=state
 const host=incarnation?.status==='inhabiting'?incarnation:null
 const {lease,error:leaseError,refresh:refreshLease}=useWorldLease(host?id:null,host)
 const dialog=useRef<HTMLDialogElement>(null)
 const [tab,setTab]=useState<'profile'|'records'|'stones'>('profile')
 const [name,setName]=useState(''),[avatar,setAvatar]=useState<string|null>(null)
 useEffect(()=>{
  if(phase==='new'||phase==='error'||message)dialog.current?.showModal()
 },[phase,message])
 const close=()=>dialog.current?.close()
 const loading=phase==='loading'
 const label=profile?.display_name??(loading?'正在讀取修士身分…':id?'修士身分':'訪客身分')
 const title=tab==='records'?'論道戰績':tab==='stones'?'靈石紀錄':label
 return <div className="dao-account" data-world-host={!!host}><button type="button" className="account-trigger" onClick={()=>dialog.current?.showModal()}>
 {profile?.avatar_url&&<img width={27} height={27} decoding="async" src={profile.avatar_url} alt=""/>}
 <span className="account-identity"><strong>{label}</strong>{!loading&&<small>{profile?membership?.name??'散修':id?'我的宗門':'登入'}</small>}</span>
 {phase==='ready'&&profile&&id&&<StoneBalance playerId={id}/>}</button>
 {host&&<a className="account-host-link" href={'#world-roster/'+characterNumber(host.character.number)}>
  <span>宿主 {characterNumber(host.character.number)} · 第 {host.life.generation} 世</span>
  {lease?.condition!=='normal'&&<strong className="account-host-warning" data-condition={lease?.condition??'released'} role="status">
   {lease?leaseText[lease.condition]:'上一世已結束'}
  </strong>}
 </a>}
 <dialog ref={dialog} className={profile?'account-dialog jade-frame account-records jade-register':'account-dialog jade-frame'} aria-labelledby="account-title" onClose={()=>setTab('profile')}>
 <button className="account-close" aria-label="關閉帳號面板" onClick={close}>×</button>
 {profile?<header className="register-heading">
  <h2 id="account-title">{title}</h2>
  {tab==='profile'
   ?<img width={54} height={54} decoding="async" loading="lazy" src={profile.avatar_url??'/avatars/peak.svg'} alt=""/>
   :<strong>{profile.display_name}{membership&&' · '+membership.name}</strong>}
 </header>:<header><img width={54} height={54} decoding="async" loading="lazy" src="/avatars/peak.svg" alt=""/><h2 id="account-title">{phase==='new'?'建立修士身分':'弈道：修仙戰場'}</h2></header>}
 {profile&&<nav aria-label="個人檔案分頁">{([['profile','個人檔案'],['records','論道戰績'],['stones','靈石紀錄']] as const).map(([key,text])=>
  <button type="button" key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{text}</button>)}</nav>}
 {profile&&tab==='records'?<BattleRecords/>:profile&&id&&tab==='stones'?<StoneHistory playerId={id}/>:<>
 {phase==='new'?<form onSubmit={e=>{e.preventDefault();void model.create(name,avatar)}}>
 <label htmlFor="dao-name">修士名稱</label><input id="dao-name" value={name} onChange={e=>setName(e.target.value)} maxLength={16} autoComplete="off" required aria-describedby="name-help"/>
 <small id="name-help">2–16 個中文字、英文字母或數字</small>
 <fieldset><legend>頭像（選填）</legend>{[null,...avatars].map((a,i)=><button key={i} type="button" aria-pressed={avatar===a} onClick={()=>setAvatar(a)}>{a&&<img width={27} height={27} decoding="async" loading="lazy" src={a} alt=""/>}{['略過','青玉','山印'][i]}</button>)}</fieldset>
 <button className="account-primary" disabled={!validName(name)||busy}>建立修士並分配宗門</button></form>
 :phase==='loading'?<p>讀取修士資料中…</p>:phase==='error'?<button onClick={()=>void model.retry()}>重新讀取</button>
 :profile?<section className="cultivator-profile" aria-label="修士資料">
  <div className="profile-sect">
   {sect&&<span className="profile-emblem" aria-hidden="true">{sect.emblem}</span>}
   <div><h3>{membership?.name??'散修'}</h3>
    <p>{membership?titles[membership.role]:'尚未加入宗門'}</p>
    {sect&&<p>{sect.mountain_name} · {sect.elevation_meters.toLocaleString('zh-TW')} 公尺 · 弟子 {sect.member_count} 人</p>}
   </div>
   {sect&&<button type="button" onClick={()=>{close();visit?.()}}>前往宗門山門</button>}
  </div>
  <p className="profile-id">玩家 ID <code>{id}</code></p>
  {host&&<><p><a href={'#world-roster/'+characterNumber(host.character.number)} onClick={close}>
   宿主 {characterNumber(host.character.number)} · 第 {host.life.generation} 世
  </a></p><LeaseStatus lease={lease} error={leaseError} refresh={refreshLease} recover={()=>{close();void model.retry()}}/></>}
 </section>
 :<><p>{model.connected?'使用 Google 帳號建立或找回你的修士身分。':'此環境尚未連接玩家帳號服務。訪客可以遊覽全島與單機演練。'}</p>
 <button className="account-primary" disabled={!model.connected||busy} onClick={()=>void model.login()}>使用 Google 帳號登入</button>
 <p><a href="/privacy.html">隱私權政策</a> · <a href="/terms.html">試玩服務條款</a></p></>}
 </>}
 {message&&<p role="alert">{message}</p>}
 <footer><button onClick={close}>{id?'返回修真世界':'訪客遊覽修真世界'}</button>{id&&<button disabled={busy} onClick={()=>void model.logout()}>登出</button>}</footer>
 </dialog></div>
}
