import {spawn} from 'node:child_process'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
const profile=resolve('.local-ai/art03_2/review-browser-'+Date.now())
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
const watchdog=setTimeout(()=>proc.kill(),360000)
try{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'})
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
 console.log('Connected to isolated preview browser');const cmd=(m,p)=>send(m,p,sessionId)
 await cmd('Runtime.enable');await cmd('Page.enable')
 await cmd('Emulation.setDeviceMetricsOverride',{width:1200,height:800,deviceScaleFactor:1,mobile:false})
 const output='docs/art03_2',verify=process.argv.includes('--selection-only')
 const previous=verify?JSON.parse(await readFile(output+'/metrics.json','utf8')):{}
 const results=previous.results??{},checks=previous.checks??{}
 const evaluate=async(expression)=>(await cmd('Runtime.evaluate',{expression,returnByValue:true})).result.value
 const agent=(await send('Browser.getVersion')).product
 const gpu=await send('SystemInfo.getInfo')
 for(const [view,mode,side='red',bloom='off'] of [
   ['board','A'],['board','B'],['board','C'],['board','D'],['board','D','red','on'],
   ['full','A'],['full','D'],['full','D','black'],['full','C'],['base','B'],['base','C'],['face','D'],['halo','D'],['roles','D']
 ]){
    if(verify && !(view==='board' && mode==='D' && bloom==='off'))continue
    const key=[view,mode,side,bloom].join('-')
    const params=new URLSearchParams({view,mode,side,bloom})
    await cmd('Page.navigate',{url:'http://127.0.0.1:5173/fixtures/realm-review.html?'+params})
    let ready=false
    for(let i=0;i<100;i++){await wait(300);if(await evaluate("document.documentElement.dataset.ready==='yes'")){ready=true;break}}
    if(!ready)throw Error(key+' failed: '+errors.join(' | '))
    await wait(2200)
    if(view==='board' && !verify){
      await evaluate("document.documentElement.dataset.measure='start'")
      for(let i=0;i<180;i++){await wait(200);if(await evaluate("document.documentElement.dataset.measure==='done'"))break}
      results[key]=JSON.parse(await evaluate('document.documentElement.dataset.result'))
      const heap=await cmd('Runtime.getHeapUsage')
      results[key].jsHeapMiB=heap.usedSize/1048576
      results[key].canvas=await evaluate("Array.from(document.querySelectorAll('canvas')).map(c=>[c.width,c.height])")
    }
    if(errors.length)throw Error(errors.join('\n'))
    const {data}=await cmd('Page.captureScreenshot',{format:'jpeg',quality:92})
    await writeFile(output+'/'+key+'.jpg',Buffer.from(data,'base64'));console.log(key,results[key]??'')
    if(view==='board' && mode==='D' && bloom==='off'){
      // Left rim of the red central soldier, projected in the fixed desktop camera.
      await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:583,y:459,button:'left',clickCount:1})
      await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:583,y:459,button:'left',clickCount:1})
      await wait(250)
      checks.picked=await evaluate("document.querySelector('output')?.textContent??''")
    }
    if(view==='board' && mode==='D' && bloom==='off' && !checks.picked.includes('(4, 6)'))throw Error('Unexpected selection '+checks.picked)
    if(view==='full' && mode==='D' && side==='red'){
      await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:650,y:440,button:'left',clickCount:1})
      for(let i=1;i<=12;++i)await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',x:650+i*7,y:440,button:'left',buttons:1})
      await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:734,y:440,button:'left',clickCount:1})
      await wait(320)
      const rotated=await cmd('Page.captureScreenshot',{format:'jpeg',quality:92})
      checks.rotationChanged=rotated.data!==data
      await writeFile(output+'/gallery-orbit.jpg',Buffer.from(rotated.data,'base64'))
    }
    await writeFile(output+'/metrics.json',JSON.stringify({browser:agent,renderer:gpu.gpu.auxAttributes.glRenderer,results,checks,errors},null,2))
 }
}finally{clearTimeout(watchdog);if(proc.exitCode===null)await send('Browser.close').catch(()=>{})}
