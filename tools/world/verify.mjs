import assert from 'node:assert/strict'
import {writeFile, mkdir} from 'node:fs/promises'
import {withBrowser} from '../ink/browser.mjs'

await withBrowser(async({cmd,errors,wait})=>{
 const out='docs/world/'
 await mkdir('.local-ai/world/frames',{recursive:true})
 const ev=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);return r.result.value}
 const until=async expression=>{for(let i=0;i<160;i++){if(await ev("Boolean("+expression+")"))return;await wait(100)}throw Error(expression)}
 const shot=async path=>{const s=await cmd('Page.captureScreenshot',{format:'jpeg',quality:87});await writeFile(path,Buffer.from(s.data,'base64'))}
 const click=label=>ev(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes(${JSON.stringify(label)})).click()`)
 const query=async(name,lookup=name)=>{
  await ev(`(()=>{const el=document.querySelector('.atlas-search input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(lookup)});el.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  await until("document.querySelector('.peak-results button')")
  await ev(`Array.from(document.querySelectorAll('.peak-results button')).find(b=>b.firstChild.textContent.trim()===${JSON.stringify(name)}).click()`)
 }
 await cmd('Network.enable');await cmd('Network.setCacheDisabled',{cacheDisabled:true})
 await cmd('Page.navigate',{url:'http://127.0.0.1:5173/'})
 await until("document.querySelector('canvas')?.dataset.target")
 const initial=await ev('performance.now()')
 await wait(1300)
 await shot(out+'island.jpg')
 await click('勢力分布');await wait(1250);await shot(out+'sects.jpg');await click('山峰搜尋')
 const measurements=async()=>ev(`new Promise(resolve=>{let prev=0;const times=[];const tick=t=>{if(prev)times.push(t-prev);prev=t;if(times.length<100)return requestAnimationFrame(tick);const mean=times.reduce((a,b)=>a+b)/times.length;times.sort((a,b)=>a-b);const c=document.querySelector('canvas');resolve({fps:1000/mean,mean,p95:times[94],p99:times[98],calls:+c.dataset.draw,triangles:+c.dataset.triangles,heap:performance.memory?.usedJSHeapSize,webgl:c.getContext('webgl2').getError()})};requestAnimationFrame(tick)})`)
 const wide=await measurements(),locations=[]
 for(const [name,term,tag] of [['玉山主峰','玉山','yushan'],['雪山主峰','雪山','xueshan'],['合歡山主峰','合歡','hehuan'],['北大武山','北大武','dawu'],['七星山','七星','qixing']]){
  const before=await ev("document.querySelector('canvas').dataset.target")
  const start=Date.now();await query(name,term)
  if(tag==='yushan'||tag==='xueshan')for(let i=0;i<8;i++){await shot('.local-ai/world/frames/'+tag+i+'.jpg');await wait(90)}
  const result=await ev(`(async()=>{const {mountains}=await import('/src/features/world/catalog.ts');const {anchor}=await import('/src/features/world/geo.ts');const p=mountains.find(p=>p.name===${JSON.stringify(name)});const grid=new Int16Array(await(await fetch('/world/taiwan.i16')).arrayBuffer());return {name:p.name,latitude:p.latitude,longitude:p.longitude,world:anchor(grid,p.longitude,p.latitude)}})()`)
  await until(`document.querySelector('canvas').dataset.target.split(',').every((n,i)=>Math.abs(n-${JSON.stringify(result.world)}[i])<.001)`)
  const target=await ev("document.querySelector('canvas').dataset.target");assert.notEqual(before,target)
  locations.push({...result,target,observedMs:Date.now()-start,flightMs:await ev("+document.querySelector('canvas').dataset.flightMs"),eye:await ev("document.querySelector('canvas').dataset.eye")});await shot(out+tag+'.jpg')
 }
 const close=await measurements()
 await query('北大武山');await wait(230);await query('雪山主峰');await wait(1350)
 assert.equal(await ev("document.querySelector('canvas').dataset.target"),locations[1].target)
 await query('玉山主峰','玉山');await wait(1350)
 const neighbor=await ev(`(()=>{const b=[...document.querySelectorAll('.peak-pin:not(.focus)')].find(b=>{const r=b.getBoundingClientRect();return getComputedStyle(b).visibility==='visible'&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b});const r=b.getBoundingClientRect();return {name:b.textContent,x:r.x+r.width/2,y:r.y+r.height/2}})()`)
 for(const type of ['mousePressed','mouseReleased'])await cmd('Input.dispatchMouseEvent',{type,x:neighbor.x,y:neighbor.y,button:'left',clickCount:1})
 await until("document.querySelector('.summit-title h3').textContent==="+JSON.stringify(neighbor.name))
 await click('返回全台灣');await wait(1250)
 await query('七星山');await until("document.querySelector('aside').textContent.includes('尚無宗門')")
 await query('玉山主峰');await click('發起爭奪');await until("document.querySelector('.command-panel')?.textContent.includes('紅 16')")
 await until("performance.getEntriesByType('resource').filter(r=>r.name.includes('/portraits/')).length>=21");await wait(1000)
 await shot(out+'territory-battle.jpg');await click('返回世界地圖');await until("document.querySelector('.summit-title h3')?.textContent==='玉山主峰'")
 await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:840,deviceScaleFactor:1,mobile:true});await wait(1600);await shot(out+'mobile.jpg')
 assert.deepEqual(errors,[])
 await writeFile(out+'verification.json',JSON.stringify({viewport:[1200,800],dpr:1,initialObservationMs:initial,locations,wide,close,errors},null,2)+'\n')
 console.log(JSON.stringify({wide,close,locations}))
})
