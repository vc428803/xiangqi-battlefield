import { useFrame } from '@react-three/fiber'
import {Quaternion} from 'three'
import { useRef } from 'react'

import { useGameStore } from '../store/gameStore'

export function RenderSample() {
  const sample = useRef({ frames: 0, elapsed: 0, warmup: 0 })
  const battle=useRef({frames:0,seconds:0,peakCalls:0,peakTriangles:0})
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
      battle.current.frames++
      battle.current.seconds+=delta
      battle.current.peakCalls=Math.max(battle.current.peakCalls,gl.info.render.calls)
      battle.current.peakTriangles=Math.max(battle.current.peakTriangles,gl.info.render.triangles)
    } else if(battle.current.frames) {
      console.info('Resolution sample',JSON.stringify(battle.current))
      battle.current={frames:0,seconds:0,peakCalls:0,peakTriangles:0}
    }
    const data = sample.current
    if (data.warmup < 1) { data.warmup += delta; return }
    data.frames++
    data.elapsed += delta
    if (data.elapsed < 3) return
    const ctx = gl.getContext()
    console.info('Board sample', JSON.stringify({
      fps: +(data.frames / data.elapsed).toFixed(1), calls: gl.info.render.calls,
      triangles: gl.info.render.triangles, width: ctx.drawingBufferWidth,
      height: ctx.drawingBufferHeight, dpr: gl.getPixelRatio(), version: ctx.getParameter(ctx.VERSION) as string,
      webglError: ctx.getError(), browser: navigator.userAgent,
    }))
    data.frames = 0
    data.elapsed = 0
  })
  return null
}
