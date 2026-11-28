import {spawn} from 'node:child_process'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
const profile=resolve('.local-ai/art033/review-browser-'+Date.now())
await mkdir(profile,{recursive:true})
const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--disable-extensions','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'})
const pending=new Map(),errors=[]
let endpoint,seq=0
for(let i=0;i<40;i++){try{const [port,path]=(await readFile(resolve(profile,'DevToolsActivePort'),'utf8')).trim().split(/\r?\n/);endpoint='ws://127.0.0.1:'+port+path;break}catch{await wait(250)}}
if(!endpoint)throw Error('Chrome debug endpoint unavailable')
const ws=new WebSocket(endpoint)
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j})
ws.onmessage=({data})=>{
 const msg=JSON.parse(data)
 if(msg.id){const slot=pending.get(msg.id);pending.delete(msg.id);if(msg.error)slot.reject(Error(msg.error.message));else slot.resolve(msg.result)}
 if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description??'Runtime error')
 if(msg.method==='Runtime.consoleAPICalled' && msg.params.type==='error')errors.push(msg.params.args.map(a=>a.value??a.description).join(' '))
}
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{
 const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,sessionId}))
})}
const watchdog=setTimeout(()=>proc.kill(),900000)
try{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'})
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
 console.log('Connected to isolated preview browser');const cmd=(m,p)=>send(m,p,sessionId)
 await cmd('Runtime.enable');await cmd('Page.enable')
 await cmd('Emulation.setDeviceMetricsOverride',{width:1200,height:800,deviceScaleFactor:1,mobile:false})
 const output='docs/art03_3',results={},errorsByCase={}
 const ev=async expression=>(await cmd('Runtime.evaluate',{expression,returnByValue:true})).result.value
 await cmd('Network.enable');await cmd('Network.setCacheDisabled',{cacheDisabled:true})
 const browser=(await send('Browser.getVersion')).product,renderer=(await send('SystemInfo.getInfo')).gpu.auxAttributes.glRenderer
 async function until(expression,limit=120000){
   const end=Date.now()+limit
   do{if(await ev(expression))return;await wait(180)}while(Date.now()<end)
   throw Error(expression+' timed out '+JSON.stringify(errors))
 }
 async function take(key){
   const {data}=await cmd('Page.captureScreenshot',{format:'jpeg',quality:94})
   await writeFile(output+'/'+key+'.jpg',Buffer.from(data,'base64'))
 }
 async function sample(motion){
   await ev("document.documentElement.dataset.motion='"+motion+"'; document.documentElement.dataset.measure='start'")
   if(motion!=='still')await ev("window.dispatchEvent(new Event('"+(motion==='rotate'?'trial-orbit':'trial-round')+"'))")
   await until("document.documentElement.dataset.measure==='done'")
   const measured=JSON.parse(await ev('document.documentElement.dataset.result'))
   if(motion==='rotate')await ev("window.dispatchEvent(new Event('trial-orbit'))")
   if(motion==='combat')measured.orders=JSON.parse(await ev('document.documentElement.dataset.orders'))
   return measured
 }
 const low=process.argv.includes('--low-smoke')
 const cases=low?[['board','C']]:[
   ['full','C','0'],['full','B'],['face','C','0'],['face','B'],['full','C','1'],['full','C','2'],
   ['full','A'],['full','D','0','red'],['full','D','0','black'],['base','C'],['base','D'],['base','D','legacy'],
   ...['A','B','C','D'].map(mode=>['board',mode])
 ]
 for(const [view,mode,lod='auto',side='red'] of cases){
   const key=[view,mode,lod,side].join('-');errors.length=0
   const params=new URLSearchParams({view,mode,lod,side,cold:'1'})
   if(low)params.set('quality','low')
   const nav=Date.now()
   await cmd('Page.navigate',{url:'http://127.0.0.1:5173/fixtures/'+(lod==='legacy'?'realm-review':'lod-master')+'.html?'+params})
   const candidate=lod!=='legacy'&&['C','D'].includes(mode)
   await until("location.search==='"+'?'+params+"' && document.documentElement.dataset.ready==='yes'"+(candidate?" && document.documentElement.dataset.candidate!==undefined":""))
   const firstPaintMs=Date.now()-nav
   if(view==='board')await until('Number(document.documentElement.dataset.loadedAt)>0')
   await wait(2300)
   if(low){
     await until("document.documentElement.dataset.candidate==='2'")
     if(errors.length)throw Error(errors.join(' | '))
     await take('board-low-auto')
     await writeFile(output+'/low.json',JSON.stringify({mode,quality:'low',automaticLOD:await ev('document.documentElement.dataset.candidate'),sample:await sample('still'),errors},null,2))
     break
   }
   await take(key)
   if(view==='board'){
     if(mode==='D'){
       await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:583,y:459,button:'left',clickCount:1})
       await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:583,y:459,button:'left',clickCount:1})
       await until("document.querySelector('output')?.textContent.includes('(4, 6)')")
     }
     const rec=results[mode]={firstPaintMs,boardLoadedMs:await ev('Number(document.documentElement.dataset.loadedAt)'),assets:await ev("performance.getEntriesByType('resource').filter(e=>/master-|d.glb/.test(e.name)).map(e=>({name:new URL(e.name).pathname,ms:e.duration,bytes:e.transferSize}))"),canvas:await ev("Array.from(document.querySelectorAll('canvas')).map(c=>[c.width,c.height])")}
     if(mode==='D')rec.selected=await ev("document.querySelector('output').textContent")
     // Clear the test highlight before starting the timing window.
     if(mode==='D'){
       await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:10,y:74,button:'left',clickCount:1})
       await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:10,y:74,button:'left',clickCount:1})
     }
     for(const motion of ['still','rotate','combat'])rec[motion]=await sample(motion)
     rec.heapMiB=(await cmd('Runtime.getHeapUsage')).usedSize/1048576
     rec.webglError=await ev("document.querySelector('canvas').getContext('webgl2').getError()")
   }
   errorsByCase[key]=errors.slice()
   console.log(key,JSON.stringify(results[mode]?.still??{}),errors)
   await writeFile(output+'/metrics.json',JSON.stringify({browser,renderer,results,errorsByCase},null,2))
 }
}finally{clearTimeout(watchdog);if(proc.exitCode===null)await send('Browser.close').catch(()=>{})}
