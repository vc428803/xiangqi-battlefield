import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {build,preview} from 'vite'
import react from '@vitejs/plugin-react'
import {withBrowser} from '../ink/browser.mjs'

// A synthetic selection clock and opening board, without accounts, sockets or writes.
// The fixture entries only exist in this isolated build, never in the game bundle.
const files={
 'fixture-entry':`import React,{lazy,Suspense,useEffect,useState} from 'react'
 import {createRoot} from 'react-dom/client'
 import {PeakPool} from '/src/features/world/PeakPool'
 import {loadArena} from '/src/features/pvp/loadArena'
 import 'three'
 import '/src/styles.css'
 const Board=lazy(async()=>{await loadArena();return import('fixture-board')})
 function Entry(){
  const [board,setBoard]=useState(false)
  useEffect(()=>{const open=()=>setBoard(true);window.addEventListener('hashchange',open);return ()=>window.removeEventListener('hashchange',open)},[])
  return board?<Suspense><Board/></Suspense>:<PeakPool ready playerId="fixture-player" mountainId="fixture-mountain"/>
 }
 createRoot(document.getElementById('root')).render(<Entry/>)`,
 'fixture-board':`import React,{useState} from 'react'
 import {ChessBoardPlay} from '/src/features/pvp/ChessBoardPlay'
 import {startChess} from '/src/game/online/xiangqi'
 import '/src/features/pvp/arena.css'
 export default function Board(){
  const [turn]=useState(()=>startChess(Date.now(),30000))
  return <main className="arena"><ChessBoardPlay turn={turn} view="red" enabled act={()=>{}}/></main>
 }`,
}
const base=resolve('.local-ai/peak-entry-tests')
mkdirSync(base,{recursive:true})
const outDir=mkdtempSync(join(base,'build-'))
const fixture={name:'isolated-entry-benchmark',enforce:'pre',
 resolveId(id){if(Object.hasOwn(files,id))return '\0'+id+'.tsx'},
 load(id){if(id.startsWith('\0fixture-'))return files[id.slice(1,-4)]},
 transformIndexHtml:{order:'pre',handler:()=>'<html lang="zh-Hant"><body><div id="root"></div><script type="module" src="/src/play.ts"></script></body></html>'},
 transform(code,id){if(id.replaceAll('\\','/').endsWith('/src/play.ts'))return 'import "fixture-entry"'},
}
await build({configFile:false,envDir:false,plugins:[fixture,react()],logLevel:'error',build:{outDir,emptyOutDir:false}})
let startsAt=0
const limited=process.argv.includes('--limited')
const host=await preview({configFile:false,envDir:false,build:{outDir},preview:{host:'127.0.0.1',port:0},plugins:[{
 name:'isolated-selection',configurePreviewServer(server){
  server.middlewares.use('/peak-api/status/fixture-mountain',(_req,res)=>{
   const now=Date.now()
   if(!startsAt)startsAt=now+(limited?12000:4500)
   const selected=now>=startsAt
   res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store')
   res.end(JSON.stringify({enabled:true,serverTime:new Date(now),nextDraw:new Date(selected?startsAt+300000:startsAt),
    used:Number(selected),personal:Number(selected),personalLimit:0,participants:2,status:selected?'selected':'waiting',
    matchId:selected?'fixture':null,turn:selected?{seat:'red',active:'red',deadline:new Date(startsAt+30000)}:undefined}))
  })
 },
}]})
try{
 await withBrowser(async({cmd,wait,errors})=>{
  await cmd('Network.enable')
  if(limited)await cmd('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:1250000,uploadThroughput:250000})
  await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`
   if(location.search==='?code-only') Object.defineProperty(navigator,'connection',{value:{saveData:true}})
  `})
  async function read(expression){
   const {result,exceptionDetails}=await cmd('Runtime.evaluate',{expression,returnByValue:true})
   if(exceptionDetails)throw Error(exceptionDetails.text)
   return result.value
  }
  async function until(expression){
   for(let i=0;i<800;i++){const result=await read(expression);if(result)return result;await wait(25)}
   throw Error('Missing browser evidence: '+expression+' '+errors.join(' '))
  }
  const atlasEntries=`performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname.includes('/portraits/'))`
  const modes=limited?['code-only','portrait-warm']:['code-only','portrait-warm','portrait-warm','code-only','code-only','portrait-warm']
  for(const mode of modes){
   startsAt=0
   await cmd('Network.clearBrowserCache')
   await cmd('Page.navigate',{url:host.resolvedUrls.local[0]+'?'+mode})
   await until('document.querySelector(".peak-primary")?.tagName==="BUTTON"')
   await until('!!document.querySelector("a.peak-primary")')
   assert.equal(await read('document.querySelector(".peak-seat")?.textContent'),'紅方')
   const portraitsBefore=await read(atlasEntries+'.length')
   if(mode==='code-only')assert.equal(portraitsBefore,0)
   else assert.ok(portraitsBefore>0,'Registered player did not warm any portraits')
   const selected=await read('Date.now()')
   await read('document.querySelector("a.peak-primary").click()')
   const point=await until(`(()=>{const b=document.querySelector('button[aria-label="體修 C10"]');if(!b?.style.left)return false;
    const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
   for(const type of ['mousePressed','mouseReleased'])await cmd('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1})
   await until('!!document.querySelector(\'button[aria-label="移動 E8"]\')')
   const clicked=await read('Date.now()')
   const portraitsAfter=await read(atlasEntries+'.length')
   const portraitBytesAfterEntry=await read(`${atlasEntries}.filter(e=>performance.timeOrigin+e.startTime>=${selected}).reduce((bytes,e)=>bytes+e.transferSize,0)`)
   console.log(JSON.stringify({mode,limited,portraitsBefore,portraitsAfter,portraitBytesAfterEntry,drawToSelectionMs:selected-startsAt,selectionToLegalTargetMs:clicked-selected,drawToLegalTargetMs:clicked-startsAt}))
  }
  assert.deepEqual(errors,[])
 })
}finally{await new Promise(resolve=>host.httpServer.close(resolve))}
