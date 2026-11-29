import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import react from '@vitejs/plugin-react'
import {createServer,normalizePath} from 'vite'
import {withBrowser} from '../ink/browser.mjs'
import {privateFiles} from '../../server/web-files.mjs'

// Exercise the playable board without account sessions, sockets or database writes.
const baseline='e18c945'
const files=['BoardInstances.tsx','PaintedActors.tsx','boardFurniture.ts']
 .map(file=>'src/game/cultivation/'+file)
const digest=value=>createHash('sha256').update(value).digest('hex')

async function startHost(variant){
 const inputs=new Map(),loaded=new Set(),hashes={}
 for(const file of files){
  const code=variant==='before'?execFileSync('git',['show',baseline+':'+file],{encoding:'utf8'}):await readFile(file,'utf8')
  inputs.set(normalizePath(resolve(file)),{file,code})
  hashes[file]=digest(code.replace(/\r\n/g,'\n'))
 }
 // Serve only these three versioned modules from memory. The rest of the app,
 // fixture and browser instrumentation are identical on both loopback hosts.
 const versionedSources={name:'board-comparison-sources',enforce:'pre',load(id){
  const input=inputs.get(id.split('?')[0])
  if(!input)return null
  loaded.add(input.file)
  return input.code
 }}
 const host=await createServer({configFile:false,envDir:false,plugins:[versionedSources,react()],
  optimizeDeps:{entries:['tools/backend/tablet-arena.html']},cacheDir:'.local-ai/piece-upload-vite-'+variant,
  server:{host:'127.0.0.1',port:0,fs:{strict:true,deny:privateFiles},watch:{ignored:['**/.local-ai/**']}}})
 try{await host.listen()}catch(error){await host.close();throw error}
 return {host,loaded,hashes}
}

async function measure({cmd,wait,errors},host,reference){
  async function read(expression){
   const {result,exceptionDetails}=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,timeout:30000})
   if(exceptionDetails)throw Error(exceptionDetails.exception?.description??exceptionDetails.text)
   return result.value
  }
  async function until(expression){
   for(let i=0;i<160;i++){if(await read(expression))return;await wait(100)}
   throw Error('Timed out: '+expression+' '+errors.join('; '))
  }
  async function screenshot(name){
   if(!reference)return
   const dir='.local-ai/piece-uploads/'+reference
   await mkdir(dir,{recursive:true})
   const {data}=await cmd('Page.captureScreenshot',{format:'png'})
   await writeFile(dir+'/'+name+'.png',Buffer.from(data,'base64'))
  }
  await cmd('Page.navigate',{url:host.resolvedUrls.local[0]+'tools/backend/tablet-arena.html'})
  await cmd('Page.bringToFront')
  await until("document.documentElement.dataset.inkSOLDIER==='10' && document.querySelector('[aria-label=\"法修 B8\"]')?.style.left")
  await wait(900)
  // Also sample the idle board with native WebGL methods. DevTools timing covers
  // the whole page and is separate from the intercepted upload measurements.
  const metricValue=(metrics,name)=>{
   const item=metrics.metrics.find(entry=>entry.name===name)
   assert.ok(item,'Missing Chrome performance metric '+name)
   return item.value
  }
  const metricsBefore=await cmd('Performance.getMetrics')
  const nativeIdle=await read(`new Promise(resolve=>{
   const times=[];let previous
   function tick(now){
    if(previous!==undefined)times.push(now-previous)
    previous=now
    if(times.length<180){requestAnimationFrame(tick);return}
    times.sort((a,b)=>a-b)
    resolve({frames:times.length,meanMs:times.reduce((total,value)=>total+value,0)/times.length,
     p95Ms:times[Math.ceil(.95*times.length)-1],p99Ms:times[Math.ceil(.99*times.length)-1]})
   }
   requestAnimationFrame(tick)
  })`)
  const metricsAfter=await cmd('Performance.getMetrics')
  nativeIdle.mainThreadTaskMsPerFrame=(metricValue(metricsAfter,'TaskDuration')-metricValue(metricsBefore,'TaskDuration'))*1000/nativeIdle.frames
  // Read back one rendered frame outside the timing window. This also checks that
  // partial uploads reached WebGL, including slots reused after a capture.
  await read(`window.readPieces=()=>new Promise(resolve=>{
   const gl=document.querySelector('canvas').getContext('webgl2'),draw=gl.drawElementsInstanced,units=[]
   requestAnimationFrame(()=>{
    gl.drawElementsInstanced=function(mode,count,type,offset,instances){
     draw.apply(this,arguments)
     const program=gl.getParameter(gl.CURRENT_PROGRAM),frame=gl.getAttribLocation(program,'frame')
     if(frame<0)return
     const previous=gl.getParameter(gl.COPY_READ_BUFFER_BINDING)
     function values(location,size){
      gl.bindBuffer(gl.COPY_READ_BUFFER,gl.getVertexAttrib(location,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING))
      const data=new Float32Array(size*instances)
      gl.getBufferSubData(gl.COPY_READ_BUFFER,0,data)
      return data
     }
     const tiles=values(frame,4),states=values(gl.getAttribLocation(program,'state'),4)
     const matrices=values(gl.getAttribLocation(program,'instanceMatrix'),16)
     gl.bindBuffer(gl.COPY_READ_BUFFER,previous)
     for(let i=0;i<instances;i++)units.push({square:tiles[4*i+3],side:tiles[4*i+1],
      sector:tiles[4*i]*2+tiles[4*i+2],selected:states[4*i],x:matrices[i*16+12],z:matrices[i*16+14]})
    }
    requestAnimationFrame(()=>{gl.drawElementsInstanced=draw;resolve(units)})
   })
  });true`)
  await read(`window.measureUploads=(frames,button)=>new Promise(resolve=>{
   const gl=document.querySelector('canvas').getContext('webgl2')
   const upload=gl.bufferSubData,draw=gl.drawElementsInstanced
   let calls=0,bytes=0,draws=0,previous
   const times=[]
   function sample(time){
    if(previous===undefined){
     gl.bufferSubData=function(target,dest,src,offset=0,length=0){
      if(target===gl.ARRAY_BUFFER){
       calls++
       const stride=src.BYTES_PER_ELEMENT??1
       bytes+=length?length*stride:src.byteLength-offset*stride
      }
      return upload.apply(this,arguments)
     }
     gl.drawElementsInstanced=function(){draws++;return draw.apply(this,arguments)}
     if(button)document.querySelector('button[aria-label="'+button+'"]').click()
    }else times.push(time-previous)
    previous=time
    if(times.length<frames){requestAnimationFrame(sample);return}
    gl.bufferSubData=upload;gl.drawElementsInstanced=draw
    const mean=times.reduce((a,b)=>a+b,0)/times.length
    times.sort((a,b)=>a-b)
    resolve({frames,calls,bytes,draws,meanMs:+mean.toFixed(2),p95Ms:+times[Math.ceil(frames*.95)-1].toFixed(2)})
   }
   requestAnimationFrame(sample)
  });true`)
  const idle=await read('window.measureUploads(120)')
  assert.ok(idle.draws>=120,'Expected instanced rendering throughout the sample')
  const opening=await read('window.readPieces()')
  assert.equal(opening.length,32)
  const at=(units,square,side)=>units.find(unit=>unit.square===square&&unit.side===side)
  const cannon=at(opening,64,0),horse=at(opening,1,1)
  assert.ok(cannon&&horse)
  await screenshot('opening')
  await read("document.querySelector('[aria-label=\"體修 C10\"]').click()")
  await until("!!document.querySelector('[aria-label=\"移動 E8\"]')")
  const selected=await read('window.readPieces()')
  assert.equal(at(selected,83,0)?.selected,1)
  const move=await read("window.measureUploads(90,'移動 E8')")
  assert.ok(await read("document.body.innerText.includes('C10 → E8')"))
  const moved=await read('window.readPieces()')
  assert.equal(moved.length,32)
  assert.ok(at(moved,67,0)&&!at(moved,83,0))
  await screenshot('move')
  await read("Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='重設測試局').click()")
  await until("!!document.querySelector('[aria-label=\"法修 B8\"]')")
  await read("document.querySelector('[aria-label=\"法修 B8\"]').click()")
  await until("!!document.querySelector('[aria-label=\"吃子 B1\"]')")
  const capture=await read("window.measureUploads(90,'吃子 B1')")
  assert.ok(await read("document.body.innerText.includes('B8 → B1') && document.documentElement.dataset.inkHORSE==='3'"))
  const captured=await read('window.readPieces()')
  assert.equal(captured.length,31)
  assert.ok(!at(captured,64,0)&&!at(captured,1,1))
  assert.equal(at(captured,1,0)?.x,horse.x)
  assert.equal(at(captured,1,0)?.z,horse.z)
  assert.equal(at(captured,19,1)?.square,19,'The cannon screen remains on B3')
  await screenshot('capture')
  await cmd('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,x:180,y:220,clickCount:1})
  for(let x=200;x<=420;x+=20)await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',buttons:1,x,y:220})
  await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,x:420,y:220,clickCount:1})
  await wait(1100)
  const afterOrbit=await read('window.readPieces()')
  assert.equal(afterOrbit.length,captured.length)
  assert.ok(afterOrbit.some(unit=>unit.sector!==at(captured,unit.square,unit.side).sector),'Orbit did not change the painted direction')
  for(const unit of afterOrbit){
   const previous=at(captured,unit.square,unit.side)
   assert.equal(unit.x,previous.x)
   assert.equal(unit.z,previous.z)
  }
  await screenshot('orbit')
  assert.equal(await read("document.querySelector('canvas').getContext('webgl2').getError()"),0)
  assert.deepEqual(errors,[])
  const signature=units=>digest(JSON.stringify(units.toSorted((a,b)=>a.square-b.square)))
  return {idle,move,capture,nativeIdle,positions:{opening:signature(opening),moved:signature(moved),captured:signature(captured)}}
}

const mode=process.argv[2]
if(mode&&!['before','after','compare'].includes(mode))throw Error('Expected before, after or compare')
const order=mode==='compare'?['before','after','after','before','before','after']:[mode??'after']
const hosts=new Map(),runs=[]
try{
 for(const variant of new Set(order))hosts.set(variant,await startHost(variant))
 await withBrowser(async browser=>{
  const chrome=await browser.send('Browser.getVersion')
  await browser.cmd('Performance.enable')
  for(const variant of order){
   const entry=hosts.get(variant)
   const result=await measure(browser,entry.host,mode==='compare'?undefined:mode)
   assert.deepEqual([...entry.loaded].sort(),[...files].sort(),'Unexpected source files in benchmark')
   if(variant==='after')assert.equal(result.idle.calls,0,'Stationary instances should not rewrite vertex buffers')
   assert.ok(result.move.bytes>0&&result.capture.bytes>0,'Animated actions should upload changed slots')
   console.log(JSON.stringify({variant,...result}))
   runs.push({variant,...result})
  }
  if(mode==='compare'){
   const control=runs[0]
   assert.ok(control.idle.calls>0)
   for(const run of runs){
    assert.deepEqual(run.positions,control.positions,'Rendered board state differs between runs')
    for(const scene of ['idle','move','capture']){
     assert.equal(run[scene].draws,control[scene].draws,'Different number of instanced draws')
     if(run.variant==='after')assert.ok(run[scene].bytes<control[scene].bytes)
    }
   }
   const sourceHashes=Object.fromEntries([...hosts].map(([variant,entry])=>[variant,entry.hashes]))
   const report={baseline:execFileSync('git',['rev-parse',baseline],{encoding:'utf8'}).trim(),sourceHashes,
    instanceUpdatesSha256:digest((await readFile('src/game/cultivation/instanceUpdates.ts','utf8')).replace(/\r\n/g,'\n')),
    chrome:chrome.product,viewport:[1200,800],devicePixelRatio:1,order,runs}
   const dir='.local-ai/piece-uploads'
   await mkdir(dir,{recursive:true})
   const path=dir+'/comparison-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json'
   await writeFile(path,JSON.stringify(report,null,2)+'\n')
   console.log('Verified board states. Raw results: '+path)
  }
 })
}finally{await Promise.all([...hosts.values()].map(entry=>entry.host.close()))}
