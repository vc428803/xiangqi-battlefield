import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {withBrowser} from '../ink/browser.mjs'
const base=process.argv[2]??'http://127.0.0.1:4181'
await withBrowser(async({cmd,send,wait,errors})=>{
 const ev=async expression=>(await cmd('Runtime.evaluate',{expression,returnByValue:true})).result.value
 async function until(expr){for(let i=0;i<160;i++){if(await ev('Boolean('+expr+')'))return;await wait(100)}throw Error(expr)}
 async function tap(selector){const p=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
  await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
 await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:840,deviceScaleFactor:1,mobile:true})
 await cmd('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2})
 await cmd('Page.navigate',{url:base+'/'})
 await until("document.querySelector('.sect-list button')&&document.querySelector('canvas')")
 await tap('.sect-list button');await until("document.querySelector('.summit-title h3')?.textContent==='玉山主峰'")
 await tap('.sheet-toggle');await until("document.querySelector('.mountain-info.expanded')")
 await tap('.challenge');await until("document.querySelector('.command-panel')?.textContent.includes('紅 16')")
 assert.ok((await ev("document.querySelector('[data-territory]').textContent")).includes('太玄劍宗'))
 await until("performance.getEntriesByType('resource').filter(r=>r.name.includes('/portraits/')).length>=21")
 const count=await ev("performance.getEntriesByType('resource').filter(r=>r.name.includes('/portraits/')).length")
 assert.equal(count,21)
 const webgl=await ev("document.querySelector('canvas').getContext('webgl2').getError()")
 assert.equal(webgl,0);assert.deepEqual(errors,[])
 await writeFile('docs/world-091a/release.json',JSON.stringify({browser:(await send('Browser.getVersion')).product,renderer:(await send('SystemInfo.getInfo')).gpu.auxAttributes.glRenderer,viewport:[390,840],touchEmulation:true,loadedPortraitFiles:count,webgl,errors},null,2)+'\n')
})
