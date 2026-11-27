import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'

export function RenderSample() {
  const sample = useRef({ frames: 0, elapsed: 0, warmup: 0 })
  useFrame(({ gl }, delta) => {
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
