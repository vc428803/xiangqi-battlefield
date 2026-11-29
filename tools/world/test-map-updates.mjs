import assert from 'node:assert/strict'
import react from '@vitejs/plugin-react'
import {createServer} from 'vite'
import {withBrowser} from '../ink/browser.mjs'
import {privateFiles} from '../../server/web-files.mjs'

// Run the actual map in an isolated guest browser, with no auth or game backends.
const host=await createServer({
 configFile:false,envDir:false,plugins:[react()],cacheDir:'.local-ai/map-update-cache',
 define:{'import.meta.env.VITE_SUPABASE_URL':'""','import.meta.env.VITE_PEAK_REGISTRATION':'"closed"'},
 server:{host:'127.0.0.1',port:0,fs:{strict:true,deny:privateFiles},watch:{ignored:['**/.local-ai/**']}},
})
try {
 await host.listen()
 await withBrowser(async({cmd,wait,errors})=>{
  async function evaluate(expression){
   const {result,exceptionDetails}=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,timeout:20000})
   if(exceptionDetails)throw Error(exceptionDetails.exception?.description??exceptionDetails.text)
   return result.value
  }
  async function until(expression){
   for(let i=0;i<160;i++){
    if(await evaluate(expression))return
    await wait(100)
   }
   throw Error('Timed out: '+expression+' '+errors.join('; '))
  }
  async function search(value){
   await evaluate(`(()=>{const el=document.querySelector('.atlas-search input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});
    el.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  }
  await cmd('Page.navigate',{url:host.resolvedUrls.local[0]+'#world'})
  await cmd('Page.bringToFront')
  await until("document.querySelector('canvas')?.dataset.flightMs")
  await search('玉山東峰')
  await evaluate("document.querySelector('.peak-results button').click()")
  await until("document.querySelector('.peak-pin.focus')?.textContent==='玉山東峰' && +document.querySelector('canvas').dataset.distance<4")
  await wait(700)
  const idle=await evaluate(`new Promise(resolve=>{
   const overlay=document.querySelector('.map-labels'),canvas=document.querySelector('canvas')
   const styles=new Set([...overlay.children].map(n=>n.style))
   const original=CSSStyleDeclaration.prototype.setProperty
   let writes=0,debugWrites=0
   CSSStyleDeclaration.prototype.setProperty=function(...args){if(styles.has(this))writes++;return original.apply(this,args)}
   const monitor=new MutationObserver(records=>{debugWrites+=records.length})
   monitor.observe(canvas,{attributes:true,attributeFilter:['data-clearance','data-distance','data-eye','data-target','data-draw','data-triangles','data-lod','data-tile']})
   const frames=[];let last
   const sample=t=>{
    if(last!==undefined)frames.push(t-last)
    last=t
    if(frames.length<120){requestAnimationFrame(sample);return}
    CSSStyleDeclaration.prototype.setProperty=original;monitor.disconnect()
    const mean=frames.reduce((a,b)=>a+b,0)/frames.length
    frames.sort((a,b)=>a-b)
    resolve({frames:frames.length,labels:styles.size,styleWrites:writes,debugWrites,meanMs:+mean.toFixed(2),p95Ms:+frames[113].toFixed(2)})
   }
   requestAnimationFrame(sample)
  })`)
  await evaluate(`window.replacedPins=0;window.pinObserver=new MutationObserver(rows=>{for(const row of rows)window.replacedPins+=row.removedNodes.length});
   window.pinObserver.observe(document.querySelector('.map-labels'),{childList:true})`)
  for(const term of ['雪','雪山','雪山主','雪山主峰']){
   await search(term)
   await wait(100)
  }
  const removedDuringSearch=await evaluate('window.pinObserver.disconnect();window.replacedPins')
  await search('')
  const projected=()=>evaluate("document.querySelector('.peak-pin.focus').style.transform")
  const before=await projected()
  await cmd('Input.dispatchMouseEvent',{type:'mouseWheel',x:420,y:355,deltaX:0,deltaY:-160})
  await until("document.querySelector('.peak-pin.focus').style.transform!=="+JSON.stringify(before))
  const afterZoom=await projected()
  await cmd('Emulation.setDeviceMetricsOverride',{width:900,height:720,deviceScaleFactor:1,mobile:false})
  await until("document.querySelector('.peak-pin.focus').style.transform!=="+JSON.stringify(afterZoom))
  await until("document.querySelector('canvas').clientWidth<800 && +document.querySelector('canvas').dataset.distance<4")
  await wait(1400)
  const neighbor=await evaluate(`(()=>{
   for(const b of document.querySelectorAll('.peak-pin:not(.focus)')){
    const rect=b.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2
    if(document.elementFromPoint(x,y)===b)return {name:b.textContent,x,y}
   }
   return null
  })()`)
  assert.ok(neighbor,'Expected a clickable neighboring peak')
  for(const type of ['mousePressed','mouseReleased'])await cmd('Input.dispatchMouseEvent',{type,x:neighbor.x,y:neighbor.y,button:'left',clickCount:1})
  await until("document.querySelector('.summit-title h3')?.textContent==="+JSON.stringify(neighbor.name))
  console.log(JSON.stringify({idle,removedDuringSearch,zoomAndResize:true,pickedNeighbor:neighbor.name}))
  assert.equal(idle.styleWrites,0,'Static labels should not rewrite styles')
  assert.equal(removedDuringSearch,0,'Typing should retain existing map labels')
  assert.deepEqual(errors,[])
 })
}finally{await host.close()}
