import {useEffect,useRef,useState} from 'react'
import {Atlas,type Layer} from './Atlas'
import {useStore} from 'zustand'
import {AccountPanel} from '../auth/AccountPanel'
import {PeakRegistration} from './PeakRegistration'
import {account,readSectDirectory,type PublicSect} from '../../lib/supabase/account'
import {territoryAccess} from '../sect/membership'
import {checks,encounter,mountains,search,type Mountain} from './catalog'
import {grid,regions} from './geo'
import riversUrl from './rivers.json?url'
import datasetUrl from './mountains.json?url'
import './world.css'

export default function World({initial,battle}:{initial:Mountain|null;battle:(p:Mountain|null)=>void}){
 const playerId=useStore(account.store,s=>s.id)
 const phase=useStore(account.store,s=>s.phase)
 const membership=useStore(account.store,s=>s.membership)
 const loadingIdentity=phase==='loading',sectName=membership?.name
 const [data,setData]=useState<Int16Array|null>(null),[error,setError]=useState(false)
 const [coast,setCoast]=useState<Uint8Array|null>(null)
 const [picked,setPicked]=useState(initial),[revision,revise]=useState(0),[query,setQuery]=useState('')
 const [layer,setLayer]=useState<Layer>('山峰搜尋'),[expanded,expand]=useState(false),[quality,setQuality]=useState(1),[sheet,setSheet]=useState(false)
 const [region,setRegion]=useState<number|null>(null)
 const [scale,setScale]=useState(1)
 const searchbox=useRef<HTMLInputElement>(null)
 useEffect(()=>{const c=new AbortController()
 Promise.all(['taiwan.i16','coast.bits'].map(async file=>{const r=await fetch('/world/'+file,{signal:c.signal});if(!r.ok)throw Error();return r.arrayBuffer()})).then(([b,mask])=>{if(b?.byteLength!==grid.cols*grid.rows*2||mask?.byteLength!==Math.ceil(grid.cols*grid.rows/8))throw Error();setData(new Int16Array(b));setCoast(new Uint8Array(mask))}).catch(()=>{if(!c.signal.aborted)setError(true)})
 return ()=>c.abort()},[])
 const pick=(p:Mountain)=>{setRegion(null);setPicked(p);revise(n=>n+1);setQuery('');expand(false)}
 const home=()=>{setRegion(null);setPicked(null);revise(n=>n+1);setQuery('');expand(false)}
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
 const mySect=directory.find(row=>row.name===sectName)
 const results=query.trim()?search(query):[]
 const visit=()=>{const peak=mountains.find(p=>p.id===mySect?.mountain_id);if(peak)pick(peak)}
 const featured=directory.map(s=>mountains.find(p=>p.id===s.mountain_id)).filter((p):p is Mountain=>!!p)
 return <main className="world"><header className="world-head"><div><span className="seal">弈道</span><h1>台灣修真界域圖</h1></div><AccountPanel sect={mySect} visit={visit}/>{mySect&&<button onClick={visit}>前往宗門山門</button>}<button onClick={()=>{location.hash="pvp"}}>私人對戰</button><button onClick={()=>battle(null)}>單機演武 ↗</button></header>
 <div className="atlas-layout"><nav className="atlas-nav" aria-label="地圖圖層">{(['勢力分布','山峰搜尋','宗門名錄','靈脈分布'] as const).map((l,i)=><button key={l} aria-pressed={layer===l} onClick={()=>{home();setLayer(l);setQuery('');if(i===1)searchbox.current?.focus()}}><b aria-hidden>{['⚑','山','閣','◇'][i]}</b>{l}</button>)}</nav>
 <section className="atlas-viewport" aria-label="台灣三維地圖">{data&&coast?<Atlas directory={directory} region={region} scale={scale} coast={coast} data={data} selected={picked} revision={revision} pick={pick} layer={layer} quality={quality}/>:<p>{error?'地形讀取失敗，請重新整理。':'載入台灣地形…'}</p>}
 <div className="map-labels"/><div className="atlas-search"><label><span aria-hidden>⌕</span><input ref={searchbox} value={query} placeholder="搜尋山峰、別名或山脈" aria-label="搜尋山峰" onChange={e=>{setQuery(e.target.value);setLayer('山峰搜尋')}} onKeyDown={e=>{if(e.key==='Escape')setQuery('');if(e.key==='ArrowDown'){e.preventDefault();document.querySelector<HTMLButtonElement>('.peak-results button')?.focus()}if(e.key==='Enter'&&results.length===1)pick(results[0]!)}}/>{query&&<button onClick={()=>{setQuery('');searchbox.current?.focus()}}>清除</button>}</label>
 {query&&<div className="peak-results">{results.length?results.map(p=><button key={p.id} onClick={()=>pick(p)}>{p.name} <small>{p.elevationMeters} m · {p.mountainRange} · {owner(p)?.name??(directoryStatus||'資源山峰')}{results.some(other=>other.id!==p.id&&other.name===p.name)&&' · '+p.latitude.toFixed(4)+', '+p.longitude.toFixed(4)}</small></button>):<p>找不到符合的山峰</p>}</div>}</div>
 <footer className="map-footer"><button onClick={home}>⌖ 返回全台灣</button><label>地勢 <select aria-label="地形垂直倍率" value={scale} onChange={e=>setScale(Number(e.target.value))}><option value={1/4.5}>1×</option><option value={1}>4.5×</option><option value={1.4}>6.3×</option></select></label><label>畫質 <select value={quality} onChange={e=>setQuality(Number(e.target.value))}><option value={0}>低</option><option value={1}>標準</option><option value={2}>高</option></select></label></footer></section>
 <aside className={'mountain-info'+(sheet?' expanded':'')}><button className="sheet-toggle" aria-expanded={sheet} onClick={()=>setSheet(!sheet)}>{sheet?'縮小情報':'展開情報'}</button><h2>{picked?'山峰情報':layer==='宗門名錄'?'宗門名錄':layer==='靈脈分布'?'靈脈分布':'山河總覽'}</h2>
 {picked?<><div className="summit-title"><span>{picked.mountainRange}</span><h3>{picked.name}</h3><strong>{picked.elevationMeters.toLocaleString()} <small>公尺</small></strong></div>
 <dl><dt>山峰位置</dt><dd>{picked.latitude.toFixed(5)}° N<br/>{picked.longitude.toFixed(5)}° E</dd><dt>行政區</dt><dd>{picked.administrativeAreas.join('、')||'待查證'}</dd><dt>本版名錄排名</dt><dd>{picked.elevationRank?'第 '+picked.elevationRank+' 名':'區域示例'}</dd><dt>領地狀態</dt><dd>{sect?'永久宗門山門 · 護宗大陣保護中 · 不可佔領':directoryStatus||'資源山峰'}</dd><dt>佔據宗門</dt><dd>{sect?.name??(directoryStatus||'尚無宗門')}</dd>{sect&&<><dt>宗主</dt><dd>暫未指定</dd><dt>真人弟子</dt><dd>{sect.member_count.toLocaleString()} 人</dd></>}</dl>
 <button className="details-button" onClick={()=>expand(!expanded)}>{expanded?'收起領地':sect?'查看領地與宗門':'查看領地'}</button>
 {expanded&&<div className="territory-more"><p>OSM 快照名錄 · {picked.mountainRange==='待查證'?'山脈待查證':picked.mountainRange}。{checks[picked.id]?.coordinateDeltaM!=null?(checks[picked.id]!.coordinateDeltaM!<=150?'點位交叉相符':'點位差異待確認')+' · 相距 '+checks[picked.id]!.coordinateDeltaM+' 公尺。':'座標待第二來源確認。'}{checks[picked.id]?.comparisonElevation!=null&&'對照海拔 '+checks[picked.id]!.comparisonElevation+' 公尺。'}{picked.qid&&<a href={'https://www.wikidata.org/wiki/'+picked.qid}>對照來源 ↗</a>}</p>靈脈品級、靈氣產量及戰鬥加乘尚未定義。{sect&&<p>{sect.name}領地：{mountains.filter(m=>m.id===sect.mountain_id).map(m=><button key={m.id} onClick={()=>pick(m)}>{m.name}</button>)}</p>}<a href={picked.source} target="_blank" rel="noreferrer">查閱山峰來源 ↗</a></div>}
 {!sect&&!directoryStatus&&!loadingIdentity&&<PeakRegistration key={picked.id+'-'+playerId} mountainId={picked.id} ready={phase==='ready'}/>}
 <button className="challenge" onClick={()=>battle(picked)}>單機演武 ↗</button><small>{territoryAccess(playerId,membership)} · 勝負不移轉領地</small></>:<>
 <div className="summit-title"><span>福爾摩沙</span><h3>{layer==='宗門名錄'?'五宗山門':'台灣本島'}</h3></div>
 {layer==='靈脈分布'?<p>靈脈品級與產量尚待設定，可點選山峰查閱領地。</p>:<div className="sect-list">{featured.map(p=><button key={p.id} onClick={()=>pick(p)}><i style={{color:owner(p)?.faction_color}}>{owner(p)?.emblem}</i><span>{owner(p)?.name}<small>{p.name} · {owner(p)?.member_count} 名弟子 {mySect?.mountain_id===p.id?'· 我的宗門':''}</small></span> ›</button>)}</div>}
 <details className="range-index"><summary>依山脈找山峰</summary>{regions.slice(0,6).map(([name])=><button key={name} onClick={()=>{setLayer('山峰搜尋');setQuery(name);searchbox.current?.focus()}}>{name}</button>)}</details>
 <div className="landmarks">{[6,1,7].map(i=><button key={i} onClick={()=>{setPicked(null);setRegion(i);revise(n=>n+1)}}>{regions[i]![0]}</button>)}</div><p className="legend">▰ 凡人平原 ▲ 山地森林 ◆ 高山岩稜</p></>}
 <footer>{directoryStatus||'真人弟子人數來自宗門名錄。'}<br/><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · USGS / NOAA · 國土測繪中心<br/><a href={datasetUrl} download="taiwan-peaks.json">山峰資料（ODbL）</a> · <a href={riversUrl} download="taiwan-rivers.json">河道資料（ODbL）</a></footer></aside></div></main>
}
export type BattleContext=ReturnType<typeof encounter>
