import {lazy,Suspense,useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {Atlas,type Layer} from './Atlas'
import {useStore} from 'zustand'
import {AccountPanel} from '../auth/AccountPanel'
import {MountainCard} from './MountainCard'
import {PeakSearch} from './PeakSearch'
import {account,readSectDirectory,type PublicSect} from '../../lib/supabase/account'
import {territoryAccess} from '../sect/membership'
import {encounter,mountains,search,type Mountain} from './catalog'
import {grid,regions} from './geo'
import riversUrl from './rivers.json?url'
import datasetUrl from './mountains.json?url'
import './world.css'
import './mountain-card.css'
import type {MountainDrawCache} from '../market/MountainDrawSummary'
import {worldPeakHref} from './peakRoute'
import {guestRelease} from '../../release'

const marketEnabled=import.meta.env.VITE_MARKET_AUCTION==='enabled'
const MountainDrawSummary=marketEnabled?lazy(()=>import('../market/MountainDrawSummary')):null
const PopulationEntry=import.meta.env.VITE_WORLD_INCARNATION==='enabled'
 ?lazy(()=>import('../incarnation/WorldRoster').then(module=>({default:module.PopulationEntry}))):null
const mapLayers=['勢力分布','山峰搜尋','宗門名錄','靈脈分布'] as const

export default function World({initial,battle}:{initial:Mountain|null;battle:(p:Mountain|null)=>void}){
 const playerId=useStore(account.store,s=>s.id)
 const phase=useStore(account.store,s=>s.phase)
 const drawScope=phase+'/'+(playerId??'')
 const drawSession=useMemo<{key:string;cache:MountainDrawCache}>(()=>({key:drawScope,cache:new Map()}),[drawScope])
 const membership=useStore(account.store,s=>s.membership)
 const loadingIdentity=phase==='loading',sectName=membership?.name
 const [data,setData]=useState<Int16Array|null>(null),[error,setError]=useState(false)
 const [coast,setCoast]=useState<Uint8Array|null>(null)
 const [picked,setPicked]=useState(initial),[revision,revise]=useState(0),[query,setQuery]=useState('')
 const [waiting,setWaiting]=useState(false)
 const [layer,setLayer]=useState<Layer>('山峰搜尋'),[quality,setQuality]=useState(1),[sheet,setSheet]=useState(false)
 const [region,setRegion]=useState<number|null>(null)
 const [scale,setScale]=useState(1)
 const searchbox=useRef<HTMLInputElement>(null)
 const info=useRef<HTMLDivElement>(null)
 useEffect(()=>{const c=new AbortController()
 Promise.all(['taiwan.i16','coast.bits'].map(async file=>{const r=await fetch('/world/'+file,{signal:c.signal});if(!r.ok)throw Error();return r.arrayBuffer()})).then(([b,mask])=>{if(b?.byteLength!==grid.cols*grid.rows*2||mask?.byteLength!==Math.ceil(grid.cols*grid.rows/8))throw Error();setData(new Int16Array(b));setCoast(new Uint8Array(mask))}).catch(()=>{if(!c.signal.aborted)setError(true)})
 return ()=>c.abort()},[])
 const pick=useCallback((p:Mountain)=>{
  history.replaceState(history.state,'',worldPeakHref(p.id))
  setRegion(null);setPicked(p);revise(n=>n+1);setQuery('');setWaiting(false);setSheet(false);if(info.current)info.current.scrollTop=0
 },[])
 const home=()=>{
  history.replaceState(history.state,'','#world')
  setRegion(null);setPicked(null);revise(n=>n+1);setQuery('');setWaiting(false);setSheet(false);if(info.current)info.current.scrollTop=0
 }
 const [directory,setDirectory]=useState<PublicSect[]>([])
 const [directoryStatus,setDirectoryStatus]=useState('載入宗門情報中…')
 useEffect(()=>{
  if(loadingIdentity)return
  let active=true
  void readSectDirectory().then(rows=>{if(active){setDirectory(rows);setDirectoryStatus('')}})
   .catch(()=>{if(active){setDirectory([]);setDirectoryStatus('宗門情報未連線')}})
  return ()=>{active=false}
 },[loadingIdentity,playerId,sectName])
 const owner=(peak:Mountain)=>directory.find(row=>row.mountain_id===peak.id)
 const sect=picked?owner(picked):null
 const drawSummary=MountainDrawSummary&&picked&&!sect&&!directoryStatus&&!loadingIdentity
  ?<Suspense fallback={null}><MountainDrawSummary key={drawSession.key} mountain={picked.id}
   player={phase==='ready'?playerId:null} cache={drawSession.cache}/></Suspense>:null
 const mySect=directory.find(row=>row.name===sectName)
 const results=query.trim()?search(query):[]
 const visit=()=>{const peak=mountains.find(p=>p.id===mySect?.mountain_id);if(peak)pick(peak)}
 const featured=directory.map(s=>mountains.find(p=>p.id===s.mountain_id)).filter((p):p is Mountain=>!!p)

 function selectLayer(next:Layer){
  home()
  setLayer(next)
  if(next==='宗門名錄'||next==='靈脈分布')setSheet(true)
  if(next==='山峰搜尋')searchbox.current?.focus()
 }

 return <main className="world">
  <header className="world-head">
   <div className="world-brand"><span className="world-seal" aria-hidden="true">弈道</span><h1>台灣修真界域圖</h1></div>
   <AccountPanel sect={mySect} visit={visit}/>
  </header>
  <div className="atlas-layout">
   <section className="atlas-viewport" aria-label="台灣三維地圖">
    {data&&coast?<Atlas directory={directory} region={region} scale={scale} coast={coast} data={data} selected={picked} revision={revision} pick={pick} layer={layer} quality={quality}/>
     :<p className="world-map-status" aria-live="polite">{error?'地形讀取失敗，請重新整理。':'載入台灣地形…'}</p>}
    <div className="map-labels"/>
    <nav className="atlas-nav" aria-label="地圖圖層">
     {mapLayers.map(l=><button key={l} aria-pressed={layer===l} onClick={()=>selectLayer(l)}>{l}</button>)}
    </nav>
    <PeakSearch inputRef={searchbox} query={query} results={results} select={pick} waiting={waiting}
     toggleWaiting={()=>{setWaiting(open=>!open);setLayer('山峰搜尋')}}
     change={value=>{setQuery(value);setLayer('山峰搜尋')}}
     describe={peak=>owner(peak)?.name??(directoryStatus||'資源山峰')}/>
    <footer className="map-footer">
     <button onClick={home}>返回全台灣</button>
     <details className="map-settings">
      <summary>地圖設定</summary>
      <div className="map-settings-options">
       <label>地勢 <select name="terrainScale" aria-label="地形垂直倍率" value={scale} onChange={e=>setScale(Number(e.target.value))}><option value={1/4.5}>1×</option><option value={1}>4.5×</option><option value={1.4}>6.3×</option></select></label>
       <label>畫質 <select name="mapQuality" value={quality} onChange={e=>setQuality(Number(e.target.value))}><option value={0}>低</option><option value={1}>標準</option><option value={2}>高</option></select></label>
      </div>
     </details>
    </footer>
   </section>
   <aside aria-label={picked?'山峰情報':'世界情報'} className={'mountain-info'+(sheet?' expanded':'')}>
    <div className="world-info-heading">
     <h2>{picked?'山峰情報':layer==='宗門名錄'?'宗門名錄':layer==='靈脈分布'?'靈脈分布':'山河總覽'}</h2>
     <button className="sheet-toggle" aria-controls="world-info-content" aria-expanded={sheet} onClick={()=>setSheet(open=>!open)}>{sheet?'收合情報':'展開情報'}</button>
    </div>
    <div ref={info} id="world-info-content" className="world-info-content">
     {picked?<MountainCard key={picked.id} mountain={picked} sect={sect} directoryStatus={directoryStatus||(loadingIdentity?'載入身分中…':'')} isOwnSect={!!sect&&sect.id===mySect?.id} practice={()=>battle(picked)} practiceAccess={territoryAccess(playerId,membership)} playerId={playerId??undefined} ready={phase==='ready'} drawSummary={drawSummary}/>
      :<div className="world-overview">
       <div className="world-overview-title">
        <h3>{layer==='宗門名錄'?'五宗山門':'台灣本島'}</h3>{mySect&&<button onClick={visit}>前往宗門山門</button>}
       </div>
       <div className="world-overview-details">
        {layer==='靈脈分布'?<p>靈脈品級與產量尚待設定，可點選山峰查閱領地。</p>:<div className="sect-list">{featured.map(p=>{
         const faction=owner(p)
         return <button key={p.id} onClick={()=>pick(p)}>
          <i aria-hidden="true" style={{color:faction?.faction_color}}>{faction?.emblem}</i>
          <span>{faction?.name}<small>{p.name} · {faction?.member_count} 名弟子 {mySect?.mountain_id===p.id?'· 我的宗門':''}</small></span>
          <b aria-hidden="true">›</b>
         </button>
        })}</div>}
        <details className="range-index"><summary>依山脈找山峰</summary>{regions.slice(0,6).map(([name])=><button key={name} onClick={()=>{setLayer('山峰搜尋');setQuery(name);searchbox.current?.focus()}}>{name}</button>)}</details>
        <div className="landmarks">{[6,1,7].map(i=><button key={i} onClick={()=>{home();setRegion(i)}}>{regions[i]![0]}</button>)}</div>
        <p className="legend">▰ 凡人平原 · ▲ 山地森林 · ◆ 高山岩稜</p>
       </div>
      </div>}
     <div className="world-info-secondary">
      {PopulationEntry&&<Suspense fallback={null}><PopulationEntry/></Suspense>}
      <footer>{directoryStatus||'真人弟子人數來自宗門名錄。'}<br/><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · USGS / NOAA · 國土測繪中心<br/><a href={datasetUrl} download="taiwan-peaks.json">山峰資料（ODbL）</a> · <a href={riversUrl} download="taiwan-rivers.json">河道資料（ODbL）</a></footer>
     </div>
    </div>
   </aside>
  </div>
  <nav className="world-dock" aria-label="遊戲導覽">
   <button aria-current="page" onClick={home}><b aria-hidden="true">域</b>世界地圖</button>
   {!guestRelease&&<a href="#pvp"><b aria-hidden="true">弈</b>私人對戰</a>}
   {marketEnabled&&<>
    <a href="#market"><b aria-hidden="true">市</b>山海拍賣場</a>
    <a href="#peak-draws"><b aria-hidden="true">籤</b>山峰抽寶</a>
   </>}
   <button onClick={()=>battle(null)}><b aria-hidden="true">武</b>單機演武</button>
  </nav>
 </main>
}
export type BattleContext=ReturnType<typeof encounter>
