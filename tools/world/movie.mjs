// Encode the actual Chromium frames saved by verify.mjs, entirely offline.
import {readFile,writeFile} from 'node:fs/promises'
import {withBrowser} from '../ink/browser.mjs'
await withBrowser(async({cmd})=>{
 const shots=JSON.parse(await readFile('.local-ai/world/frames/movie.json','utf8'))
 const files=shots.map(s=>s.file)
 const durations=shots.map((s,i)=>{const diff=(shots[i+1]?.ms??0)-s.ms;return diff>0?diff:700})
 const frames=await Promise.all(files.map(async file=>(await readFile(file)).toString('base64')))
 const r=await cmd('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`(async()=>{
 const frames=await Promise.all(${JSON.stringify(frames)}.map(async b=>{const img=new Image();img.src='data:image/jpeg;base64,'+b;await img.decode();return img}))
 const canvas=document.createElement('canvas');canvas.width=960;canvas.height=640;const ctx=canvas.getContext('2d'),stream=canvas.captureStream(15)
 const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9'}),chunks=[]
 const result=new Promise(resolve=>{recorder.ondataavailable=e=>chunks.push(e.data);recorder.onstop=()=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}))}})
 recorder.start();for(let i=0;i<frames.length;i++){ctx.drawImage(frames[i],0,0,960,640);await new Promise(r=>setTimeout(r,${JSON.stringify(durations)}[i]))}
 recorder.stop();stream.getTracks().forEach(t=>t.stop());return result})()`})
 if(r.exceptionDetails||!r.result.value)throw Error(r.exceptionDetails?.exception?.description??'Video capture failed')
 await writeFile('docs/world-091a/flight.webm',Buffer.from(r.result.value.split(',')[1],'base64'))
})
