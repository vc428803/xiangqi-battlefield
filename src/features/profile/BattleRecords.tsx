import {useEffect,useRef,useState} from 'react'
import {arenaAccessToken} from '../../lib/supabase/account'

type Outcome='W'|'L'|'D'
type Cursor={key:string;ended:number}
interface Game extends Cursor {started:number|null;opponent:string|null;mountain:string|null;outcome:Outcome;reason:string;plies:number}
interface Summary {
 count:number;wins:number;losses:number;draws:number;rate:number|null
}
interface Page {page:Game[];next:Cursor|null;summary:Summary|null}
type FirstPages=Map<string,{page:Page;received:number}>
const firstPageFreshMs=30000
const modes={peak:'山峰對決',private:'私人好友對決'}
const outcomes={W:'勝',L:'敗',D:'和'}
const reasons:Record<string,string>={'general-captured':'吃掉掌門',timeout:'超時',resignation:'投降',repetition:'重複局面','no-progress':'無進展'}
const percent=(n:number|null)=>n===null?'—':(100*n).toLocaleString('zh-TW',{maximumFractionDigits:1})+'%'
const date=(t:number|null)=>t===null?'未留存':new Date(t).toLocaleString('zh-TW',{hour12:false})

async function read(mode:string,signal:AbortSignal,cursor?:Cursor):Promise<Page>{
 const token=await arenaAccessToken()
 signal.throwIfAborted()
 if(!token)throw Error('請重新登入後查看戰績。')
 const params=new URLSearchParams({mode})
 if(cursor){params.set('ended',String(cursor.ended));params.set('key',cursor.key)}
 const res=await fetch('/pvp/records?'+params.toString(),{headers:{Authorization:'Bearer '+token},signal,cache:'no-store'})
 if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))throw Error('無法讀取此分類的戰績，請確認對戰資料服務已連線。')
 return res.json() as Promise<Page>
}

function Results({mode,firstPages}:{mode:string;firstPages:FirstPages}){
 const [summary,setSummary]=useState<Summary|null>(null),[rows,setRows]=useState<Game[]>([])
 const [next,setNext]=useState<Cursor|null>(null)
 const [error,setError]=useState(''),[busy,setBusy]=useState(true),[retry,setRetry]=useState(0)
 const request=useRef<AbortController|null>(null)
 useEffect(()=>{
  function show(data:Page){
   setSummary(data.summary);setRows(data.page);setNext(data.next)
   setBusy(false)
  }
  const cached=firstPages.get(mode)
  if(cached&&Date.now()-cached.received<firstPageFreshMs&&!retry){
   show(cached.page)
  }else{
   const controller=new AbortController()
   request.current=controller
   read(mode,controller.signal).then(data=>{
    if(controller.signal.aborted)return
    firstPages.set(mode,{page:data,received:Date.now()})
    show(data)
   }).catch((e:Error)=>{if(!controller.signal.aborted){setError(e.message);setBusy(false)}})
  }
  return ()=>request.current?.abort()
 },[mode,retry,firstPages])
 async function more(){
  if(!next||busy)return
  const controller=new AbortController()
  request.current=controller;setBusy(true);setError('')
  try{
   const page=await read(mode,controller.signal,next)
   if(!controller.signal.aborted){setRows(previous=>[...previous,...page.page]);setNext(page.next)}
  }catch(e){if(!controller.signal.aborted)setError((e as Error).message)}
  finally{if(!controller.signal.aborted)setBusy(false)}
 }
 return <>
 {error&&<p role="alert">{error} {!summary&&<button onClick={()=>{setError('');setBusy(true);setRetry(retry+1)}}>重試</button>}</p>}
 {busy&&<p role="status">讀取戰績中…</p>}
 {summary&&<>
 <dl className="record-totals">{Object.entries({'總勝率':percent(summary.rate),'累計對局數':summary.count,'勝場':summary.wins,'敗場':summary.losses,'和局':summary.draws}).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
 <p>勝率以全部有效完成對局為分母，包含和局。</p>
 {summary.count>0?<><h4>歷史對局</h4><ol className="record-list">{rows.map(g=><li key={g.key}><strong>{outcomes[g.outcome]} · {g.opponent??'對手名稱未留存'}</strong><br/>
 {g.key.startsWith('peak:')?modes.peak:modes.private}{g.mountain&&' · '+g.mountain} · {g.plies} 手 · {reasons[g.reason]??g.reason}<br/>
 開始 {date(g.started)}<br/>結束 {date(g.ended)}</li>)}</ol>
 {next&&<button disabled={busy} onClick={()=>void more()}>載入較早對局</button>}</>:<p>此分類尚無有效完成對局。</p>}
 </>}
 </>
}
export function BattleRecords(){
 const [mode,setMode]=useState('private')
 const [firstPages]=useState<FirstPages>(()=>new Map())
 return <section aria-label="論道戰績"><h3>論道戰績</h3><div className="record-filters">
 <label>對戰分類 <select value={mode} onChange={e=>setMode(e.target.value)}>{Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 </div><Results key={mode} mode={mode} firstPages={firstPages}/></section>
}
