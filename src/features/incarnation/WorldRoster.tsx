import {useEffect,useRef,useState} from 'react'
import {useStore} from 'zustand'
import {account} from '../../lib/supabase/account'
import {LifeRecord} from './LifeRecord'
import {characterNumber,leaseText,lifeDate,type CharacterHistory,type RosterPage,type WorldCharacter,type WorldPopulation,type WorldSession,worldRead} from './worldSession'
import {useWorldLease} from './useWorldLease'
import './incarnation.css'
import './world-roster.css'

type Host=Extract<WorldSession,{status:'inhabiting'}>
const characterLink=(number:number)=>'#world-roster/'+characterNumber(number)

function useWorldRead<T>(path:string){
 const [revision,revise]=useState(0)
 const [result,setResult]=useState<{key:string;value?:T;error?:string}>()
 const key=path+':'+revision
 useEffect(()=>{
  const controller=new AbortController()
  void worldRead<T>(path,controller.signal).then(value=>{
   if(!controller.signal.aborted)setResult({key,value})
  },()=>{
   if(!controller.signal.aborted)setResult({key,error:'暫時無法讀取輪迴資料。'})
  })
  return ()=>controller.abort()
 },[key,path])
 return {result:result?.key===key?result:undefined,refresh:()=>revise(value=>value+1)}
}

export function PopulationEntry(){
 const {result}=useWorldRead<WorldPopulation>('population')
 const value=result?.value
 return <details className="world-population-link">
  <summary>世界人口 {value&&<>· {value.inhabited.toLocaleString()}／{value.total.toLocaleString()} 寄宿</>}</summary>
  {value&&<PopulationNumbers value={value}/>}
  <a href="#world-roster">查看輪迴名冊 ↗</a>
 </details>
}

function PopulationNumbers({value:p}:{value:WorldPopulation}){
 return <dl>{([
  ['固定總人口',p.total],['已寄宿',p.inhabited],['候補保留',p.reserved],['空宿主',p.vacant],
  ['即將解除與待結算',p.ending],['累計轉生',p.incarnations],['候補玩家',p.waiting],
 ] as const).map(([label,count])=><div key={label}><dt>{label}</dt><dd>{count.toLocaleString()}</dd></div>)}</dl>
}

function Census(){
 const {result,refresh}=useWorldRead<WorldPopulation>('population')
 const p=result?.value
 return <section className="incarnation-census" aria-labelledby="census-title">
  <header><h2 id="census-title">世界人口</h2><button type="button" disabled={!result} onClick={refresh}>更新統計</button></header>
  {p?<PopulationNumbers value={p}/>
  :result?.error?<p role="alert">{result.error}</p>:<p role="status">讀取世界人口…</p>}
 </section>
}

function Portrait({character}:{character:WorldCharacter}){
 return <img className="incarnation-portrait" src={'/avatars/'+character.appearance+'.svg'} alt="" width={46} height={46}/>
}

function CharacterDetails({character}:{character:WorldCharacter}){
 return <>
  <dl className="roster-character-facts">
   <div><dt>出身</dt><dd>{character.birthplace}</dd></div>
   <div><dt>所在地</dt><dd>{character.location}</dd></div>
   <div><dt>基礎身分</dt><dd>{character.gender}{character.realm&&' · '+character.realm}</dd></div>
  </dl>
  <p className="roster-biography">{character.background}</p>
 </>
}

function HostSummary({host,player}:{host:Host;player:string}){
 const {lease,error,refresh}=useWorldLease(player,host)
 const {character,life}=host
 return <section className="roster-host incarnation-register" aria-labelledby="my-host-name">
  <header className="roster-identity">
   <Portrait character={character}/>
   <div><p className="roster-section-label">我的宿主</p><h2 id="my-host-name">{character.name}</h2>
    <p className="roster-identity-meta">#{characterNumber(character.number)} · 第 {life.generation} 世</p></div>
  </header>
  <CharacterDetails character={character}/>
  <section className="roster-lease" data-condition={lease?.condition??'ended'} aria-label="寄宿期限">
   <div className="roster-lease-heading">
    <div><p className="roster-section-label">寄宿期限 · 台灣時間</p>
     {lease&&<time dateTime={lease.expiresAt}>{lifeDate(lease.expiresAt)}</time>}</div>
    <strong>{lease?leaseText[lease.condition]:'這一世已經結束'}</strong>
   </div>
   {lease&&<p>{lease.condition==='completing'?'進行中的棋局會照原規則結算。':'山峰對決正式分出勝負後，勝敗雙方各續期 30 天。'}</p>}
   {error&&<p role="alert">暫時無法確認最新期限。 <button type="button" onClick={refresh}>重新查詢</button></p>}
  </section>
 </section>
}

const characterStatus={inhabited:'已寄宿',vacant:'空宿主',reserved:'候補保留'}

function Records({number,own}:{number:string;own:boolean}){
 const [before,setBefore]=useState<number|null>(null)
 const {result,refresh}=useWorldRead<CharacterHistory>('character/'+number+(before?'?before='+before:''))
 if(!result)return <section className="incarnation-register"><p role="status">讀取前世紀錄…</p></section>
 if(!result.value)return <section className="incarnation-register"><p role="alert">{result.error} <button type="button" onClick={refresh}>重試</button></p></section>
 const {character,count,lives}=result.value
 const oldest=lives.at(-1)?.generation
 return <>
  {!own&&<section className="incarnation-register" aria-labelledby="roster-character-name">
   <header className="roster-identity">
    <Portrait character={character}/>
    <div><p className="roster-section-label">{characterStatus[character.status]}</p><h2 id="roster-character-name">{character.name}</h2>
     <p className="roster-identity-meta">#{characterNumber(character.number)}</p></div>
   </header>
   <CharacterDetails character={character}/>
  </section>}
  <section className="incarnation-register" aria-labelledby="roster-timeline-title">
   <header className="roster-timeline-heading"><h2 id="roster-timeline-title">歷次寄宿</h2><p>共 {count} 世</p></header>
   {lives.length===0?<p>這名角色尚無寄宿紀錄。</p>:<ol className="incarnation-timeline">{lives.map(life=><li key={life.generation}>
    <header><h3>第 {life.generation} 世</h3><span data-active={life.endedAt===null}>{life.endedAt?'已結束':'現世'}</span></header>
    <LifeRecord life={life}/>
   </li>)}</ol>}
   {(oldest!==undefined&&oldest>1||before!==null)&&<footer className="incarnation-navigation">
    {oldest!==undefined&&oldest>1&&<button type="button" onClick={()=>setBefore(oldest)}>較早寄宿</button>}
    {before!==null&&<button type="button" onClick={()=>setBefore(null)}>回到最新</button>}
   </footer>}
  </section>
 </>
}

function Directory({selected}:{selected:string|undefined}){
 const [term,setTerm]=useState(''),[query,setQuery]=useState('')
 const [cursors,setCursors]=useState([0])
 const [expanded,setExpanded]=useState<boolean|null>(null)
 const open=expanded??!selected
 const params=new URLSearchParams()
 if(query)params.set('q',query)
 if(cursors.at(-1))params.set('after',String(cursors.at(-1)))
 const {result,refresh}=useWorldRead<RosterPage>('roster'+(params.size?'?'+params.toString():''))
 const page=result?.value
 const next=page?.next
 return <section className="incarnation-register roster-index" aria-labelledby="roster-title" data-expanded={open}>
  <header className="roster-index-heading"><h2 id="roster-title">世界角色</h2>
   <button className="roster-search-toggle" type="button" aria-controls="roster-search" aria-expanded={open}
    onClick={()=>setExpanded(!open)}>{open?'收起搜尋':'展開搜尋'}</button>
  </header>
  <div id="roster-search" className="roster-index-content">
  <form onSubmit={event=>{event.preventDefault();setQuery(term.trim());setCursors([0])}}>
   <label htmlFor="roster-query">姓名或五位編號</label>
   <div className="roster-search-row"><input id="roster-query" value={term} onChange={event=>setTerm(event.target.value)} maxLength={25}/>
    <button type="submit">搜尋</button></div>
  </form>
  {page?<ul className="incarnation-directory">{page.characters.map(character=><li key={character.id}>
   <a href={characterLink(character.number)} aria-label={character.name+'，角色編號 '+characterNumber(character.number)}
    aria-current={characterNumber(character.number)===selected?'page':undefined}>
    <Portrait character={character}/><strong>{character.name}</strong><span>{characterNumber(character.number)}</span></a>
  </li>)}</ul>:result?.error?<p role="alert">{result.error} <button onClick={refresh}>重試</button></p>:<p role="status">讀取角色名冊…</p>}
  {page?.characters.length===0&&<p>找不到符合的角色。</p>}
  {(next||cursors.length>1)&&<footer className="incarnation-navigation">
   {cursors.length>1&&<button type="button" disabled={!page} onClick={()=>setCursors(current=>current.slice(0,-1))}>上一頁</button>}
   <span>第 {cursors.length} 頁</span>
   {next&&<button type="button" onClick={()=>setCursors([...cursors,next])}>下一頁</button>}
  </footer>}
  </div>
 </section>
}

export default function WorldRoster({number}:{number?:string}){
 const mine=useStore(account.store,state=>state.incarnation)
 const player=useStore(account.store,state=>state.id)
 const host=mine?.status==='inhabiting'?mine:null
 const ownNumber=host?characterNumber(host.character.number):undefined
 const selected=number??ownNumber
 const viewingOwn=!!(host&&player&&selected===ownNumber)
 const page=useRef<HTMLElement>(null)
 useEffect(()=>{if(page.current)page.current.scrollTop=0},[number])
 return <main className="incarnation-roster" ref={page}>
  <header className="incarnation-roster-head">
   <nav aria-label="名冊導覽"><a href="#world">← 返回世界地圖</a>
    {ownNumber&&!viewingOwn?<a href={'#world-roster/'+ownNumber}>回到我的宿主</a>:
     number&&!ownNumber&&<a href="#world-roster">名冊總覽</a>}</nav>
   <h1>輪迴名冊</h1>
  </header>
  <div className="roster-spread" data-reading={!!selected} data-own={viewingOwn}>
   {selected&&<div className="roster-folio">
    {viewingOwn&&host&&player&&<HostSummary host={host} player={player}/>}
    <div className="roster-history"><Records key={selected} number={selected} own={viewingOwn}/></div>
   </div>}
   <Directory selected={selected}/>
   <Census/>
  </div>
 </main>
}
