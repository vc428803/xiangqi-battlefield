import {useEffect,useRef,useState} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'

type Outcome='W'|'L'|'D'
type Cursor={key:string;ended:number}
interface Game extends Cursor {started:number|null;opponent:string|null;mountain:string|null;outcome:Outcome;reason:string;plies:number}
interface Summary {
 count:number;wins:number;losses:number;draws:number;rate:number|null;streak:number;best:number
 windows:{limit:number;count:number;rate:number|null}[];recent:Outcome[];trend:{games:number;rate:number}[]
}
interface Page {page:Game[];next:Cursor|null;partial:boolean;summary:Summary|null}
const modes={all:'全部真人對局',peak:'山峰對戰',private:'私人好友切磋'}
const versions={'xiangqi-capture-v1':'掌門斬首制','xiangqi-casual-v1':'歷史象棋制','online-turn-v1':'歷史 RPG 輪流制'}
const outcomes={W:'勝',L:'敗',D:'和'}
const reasons:Record<string,string>={'general-captured':'吃掉掌門',timeout:'超時',resignation:'投降',repetition:'重複局面','no-progress':'無進展',checkmate:'將死',stalemate:'困斃','perpetual-check':'長將',general:'掌門陣亡',score:'戰略積分',survivors:'存活人數',health:'剩餘生命',equal:'平手裁決'}
const percent=(n:number|null)=>n===null?'—':(100*n).toLocaleString('zh-TW',{maximumFractionDigits:1})+'%'
const date=(t:number|null)=>t===null?'未留存':new Date(t).toLocaleString('zh-TW',{hour12:false})

async function read(mode:string,version:string,signal:AbortSignal,cursor?:Cursor):Promise<Page>{
 const token=await arenaAccessToken()
 if(!token)throw Error('請重新登入後查看戰績。')
 const params=new URLSearchParams({mode,version})
 if(cursor){params.set('ended',String(cursor.ended));params.set('key',cursor.key)}
 const res=await fetch('/pvp/records?'+params.toString(),{headers:{Authorization:'Bearer '+token},signal,cache:'no-store'})
 if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))throw Error('無法讀取此分類的戰績，請確認對戰資料服務已連線。')
 return res.json() as Promise<Page>
}

function Results({mode,version}:{mode:string;version:string}){
 const [summary,setSummary]=useState<Summary|null>(null),[rows,setRows]=useState<Game[]>([])
 const [partial,setPartial]=useState(false),[next,setNext]=useState<Cursor|null>(null)
 const [error,setError]=useState(''),[busy,setBusy]=useState(true),[retry,setRetry]=useState(0)
 const request=useRef<AbortController|null>(null)
 useEffect(()=>{
  const controller=new AbortController()
  request.current=controller
  read(mode,version,controller.signal).then(data=>{
   if(controller.signal.aborted)return
   setSummary(data.summary);setRows(data.page);setNext(data.next);setPartial(data.partial)
  }).catch((e:Error)=>{if(!controller.signal.aborted)setError(e.message)})
   .finally(()=>{if(!controller.signal.aborted)setBusy(false)})
  return ()=>request.current?.abort()
 },[mode,version,retry])
 async function more(){
  if(!next||busy)return
  const controller=new AbortController()
  request.current=controller;setBusy(true);setError('')
  try{
   const page=await read(mode,version,controller.signal,next)
   if(!controller.signal.aborted){setRows(previous=>[...previous,...page.page]);setNext(page.next)}
  }catch(e){if(!controller.signal.aborted)setError((e as Error).message)}
  finally{if(!controller.signal.aborted)setBusy(false)}
 }
 return <>
 {partial&&<p role="status">山峰戰績來源未連接，目前僅統計私人好友切磋。</p>}
 {error&&<p role="alert">{error} {!summary&&<button onClick={()=>{setError('');setBusy(true);setRetry(retry+1)}}>重試</button>}</p>}
 {busy&&<p role="status">讀取戰績中…</p>}
 {summary&&<>
 <dl className="record-totals">{Object.entries({'有效完成':summary.count,'勝場':summary.wins,'敗場':summary.losses,'和局':summary.draws,'生涯勝率':percent(summary.rate),'目前連勝':summary.streak,'最高連勝':summary.best}).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
 <p>勝率以全部有效完成對局為分母，包含和局。</p>
 {summary.windows.map(w=><div key={w.limit}>最近 {w.limit} 場勝率 <strong>{percent(w.rate)}</strong>（實際 {w.count} 場）</div>)}
 {summary.count>0?<><h4>最近十場 · 由近至遠</h4><div className="record-outcomes">{summary.recent.map((o,i)=><span key={i} data-result={o}>{outcomes[o]}</span>)}</div>
 <h4>歷來累計勝率</h4>
 <svg viewBox="0 0 300 80" width="100%" height="90" role="img" aria-label={'由第 1 場至第 '+summary.count+' 場，最新勝率 '+percent(summary.rate)}>
 <path d="M4 4 V76 H296" fill="none" stroke="#998966"/>
 <polyline fill="none" stroke="#dfbd73" strokeWidth="2" points={summary.trend.map(p=>[4+292*(p.games-1)/Math.max(1,summary.count-1),76-72*p.rate].join(',')).join(' ')}/>
 {summary.trend.length===1&&summary.trend.map(p=><circle key={p.games} cx="4" cy={76-72*p.rate} r="3" fill="#dfbd73"/>)}</svg>
 <h4>歷史對局</h4><ol className="record-list">{rows.map(g=><li key={g.key}><strong>{outcomes[g.outcome]} · {g.opponent??'對手名稱未留存'}</strong><br/>
 {g.key.startsWith('peak:')?modes.peak:modes.private}{g.mountain&&' · '+g.mountain} · {g.plies} 手 · {reasons[g.reason]??g.reason}<br/>
 開始 {date(g.started)}<br/>結束 {date(g.ended)}</li>)}</ol>
 {next&&<button disabled={busy} onClick={()=>void more()}>載入較早對局</button>}</>:<p>此分類與規則版本尚無有效完成對局。</p>}
 </>}
 </>
}
export function BattleRecords(){
 const [mode,setMode]=useState('all'),[version,setVersion]=useState('xiangqi-capture-v1')
 return <section aria-label="論道戰績"><h3>論道戰績</h3><div className="record-filters">
 <label>對戰分類 <select value={mode} onChange={e=>setMode(e.target.value)}>{Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>規則版本 <select value={version} onChange={e=>setVersion(e.target.value)}>{Object.entries(versions).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 </div><Results key={mode+version} mode={mode} version={version}/></section>
}
