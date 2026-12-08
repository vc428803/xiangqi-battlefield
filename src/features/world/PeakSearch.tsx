import {useRef,type KeyboardEvent,type RefObject} from 'react'
import type {Mountain} from './catalog'
import {WaitingPeakResults} from './WaitingPeakResults'
import './peak-search.css'

const waitingEnabled=import.meta.env.VITE_PEAK_REGISTRATION==='enabled'

interface PeakSearchProps {
 inputRef:RefObject<HTMLInputElement|null>
 query:string
 results:readonly Mountain[]
 describe:(mountain:Mountain)=>string
 change:(value:string)=>void
 select:(mountain:Mountain)=>void
 waiting:boolean
 toggleWaiting:()=>void
}

export function PeakSearch({inputRef,query,results,describe,change,select,waiting,toggleWaiting}:PeakSearchProps){
 const list=useRef<HTMLDivElement>(null)
 const nameCounts=new Map<string,number>()
 for(const result of results)nameCounts.set(result.name,(nameCounts.get(result.name)??0)+1)

 function clear(){
  change('')
  inputRef.current?.focus()
 }

 function handleInputKey(event:KeyboardEvent<HTMLInputElement>){
  if(event.nativeEvent.isComposing)return
  if(event.key==='Escape'&&query)clear()
  if(event.key==='Escape'&&!query&&waiting)toggleWaiting()
  if(event.key==='ArrowDown'&&(waiting||results.length)){
   event.preventDefault()
   list.current?.querySelector<HTMLButtonElement>('[data-peak-result]')?.focus()
  }
  if(event.key==='Enter'&&!waiting&&results.length===1)select(results[0]!)
 }

 function handleResultKey(event:KeyboardEvent<HTMLButtonElement>,index:number){
  if(event.key==='Escape'){
   if(!query&&waiting)toggleWaiting()
   clear()
   return
  }
  if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return
  event.preventDefault()
  const next=index+(event.key==='ArrowDown'?1:-1)
  if(next<0)inputRef.current?.focus()
  else list.current?.querySelectorAll<HTMLButtonElement>('[data-peak-result]')[next]?.focus()
 }

 return <div className="atlas-search" role="search" aria-label="山峰搜尋">
  <div className="peak-search-bar">
   <span className="peak-search-lantern" aria-hidden="true">春</span>
   <div className="peak-search-field">
    <span className="peak-search-icon" aria-hidden="true"/>
    <input name="peakSearch" ref={inputRef} value={query} placeholder="搜尋山峰、別名或山脈"
     aria-label="搜尋山峰" onChange={event=>change(event.target.value)} onKeyDown={handleInputKey}/>
    {query&&<button type="button" className="peak-search-clear" onClick={clear}
     aria-label="清除山峰搜尋">清除</button>}
   </div>
   {waitingEnabled&&<button type="button" className="peak-waiting-toggle"
    aria-pressed={waiting} onClick={toggleWaiting}>有人候戰</button>}
  </div>
  {waitingEnabled&&waiting?<WaitingPeakResults list={list} results={query.trim()?results:null} select={select} resultKey={handleResultKey}/>
   :query&&<div className="peak-results" ref={list} aria-label="山峰搜尋結果">
   {results.length?results.map((mountain,index)=><button type="button" data-peak-result key={mountain.id}
    onClick={()=>select(mountain)} onKeyDown={event=>handleResultKey(event,index)}>{mountain.name}
    <small>{mountain.elevationMeters} m · {mountain.mountainRange} · {describe(mountain)}
     {(nameCounts.get(mountain.name)??0)>1&&' · '+mountain.latitude.toFixed(4)+', '+mountain.longitude.toFixed(4)}
    </small>
   </button>):<p role="status">找不到符合的山峰</p>}
  </div>}
 </div>
}
