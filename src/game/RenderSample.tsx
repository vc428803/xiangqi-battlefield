import { useFrame,useThree } from '@react-three/fiber'
import {Quaternion} from 'three'
import { useRef,useEffect } from 'react'

import { useGameStore } from '../store/gameStore'

import {watchPasses} from './assets/passSample'

export function RenderSample() {
  const renderer=useThree(s=>s.gl),passes=useRef<ReturnType<typeof watchPasses>|null>(null)
  const times=useRef<number[]>([])
  useEffect(()=>{const observer=watchPasses(renderer);passes.current=observer;return ()=>observer.dispose()},[renderer])
  const sample = useRef({ frames: 0, elapsed: 0, warmup: 0 })
  const battle=useRef({frames:0,seconds:0,peakCalls:0,peakTriangles:0})
  const resolutionTimes=useRef<number[]>([])
  const orientation=useRef(new Quaternion()),orbit=useRef({frames:0,seconds:0})
  useFrame(({gl,camera},delta)=>{
    if(orientation.current.angleTo(camera.quaternion)>.0001){
      orbit.current.frames++;orbit.current.seconds+=delta
      orientation.current.copy(camera.quaternion)
    }else if(orbit.current.frames){
      if(orbit.current.frames>=5)console.info('Orbit sample',JSON.stringify(orbit.current))
      orbit.current={frames:0,seconds:0}
    }
    if(useGameStore.getState().match.phase==='RESOLVING') {
      resolutionTimes.current.push(delta*1000)
      battle.current.frames++
      battle.current.seconds+=delta
      battle.current.peakCalls=Math.max(battle.current.peakCalls,gl.info.render.calls)
      battle.current.peakTriangles=Math.max(battle.current.peakTriangles,gl.info.render.triangles)
    } else if(battle.current.frames) {
      const sorted=resolutionTimes.current.sort((a,b)=>a-b)
      console.info('Resolution sample',JSON.stringify({...battle.current,p95Ms:sorted[Math.ceil(sorted.length*.95)-1],p99Ms:sorted[Math.ceil(sorted.length*.99)-1]}))
      resolutionTimes.current=[]
      battle.current={frames:0,seconds:0,peakCalls:0,peakTriangles:0}
    }
    const data = sample.current
    if (data.warmup < 1) { data.warmup += delta; return }
    times.current.push(delta*1000)
    data.frames++
    data.elapsed += delta
    if (data.elapsed < 3) return
    const ctx = gl.getContext()
    const sorted=times.current.sort((a,b)=>a-b),p=passes.current?.counts
    console.info('Board sample', JSON.stringify({
      fps: +(data.frames / data.elapsed).toFixed(1), calls: gl.info.render.calls,
      meanMs:+(data.elapsed*1000/data.frames).toFixed(2),p95Ms:sorted[Math.ceil(sorted.length*.95)-1],p99Ms:sorted[Math.ceil(sorted.length*.99)-1],
      renderCpuMs:p?.renderCpuMs,renderCpuPeak:p?.renderCpuPeak,programs:gl.info.programs?.length,textures:gl.info.memory.textures,
      mainTriangles:gl.info.render.triangles-(p?.shadow??0)-(p?.extra??0),shadowTriangles:p?.shadow,extraTriangles:p?.extra,
      shadowCalls:p?.shadowCalls,extraCalls:p?.extraCalls,
      triangles: gl.info.render.triangles, width: ctx.drawingBufferWidth,
      height: ctx.drawingBufferHeight, dpr: gl.getPixelRatio(), version: ctx.getParameter(ctx.VERSION) as string,
      webglError: ctx.getError(), browser: navigator.userAgent,
    }))
    times.current=[]
    data.frames = 0
    data.elapsed = 0
  })
  return null
}
