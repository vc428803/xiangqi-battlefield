import type {WebGLRenderer} from 'three'

// Observe existing passes in development. Do not render the scene a second time.
export function watchPasses(gl:WebGLRenderer){
  const originalShadow=gl.shadowMap.render.bind(gl.shadowMap),originalDraw=gl.renderBufferDirect.bind(gl)
  const render=gl.render.bind(gl)
  let shadow=false
  const counts={shadow:0,shadowCalls:0,extra:0,extraCalls:0,renderCpuMs:0,renderCpuPeak:0}
  gl.render=function(...args){
    const start=performance.now()
    try{return render.apply(this,args)}finally{counts.renderCpuMs=performance.now()-start;counts.renderCpuPeak=Math.max(counts.renderCpuPeak,counts.renderCpuMs)}
  }
  gl.shadowMap.render=function(...args){
    counts.shadow=counts.shadowCalls=counts.extra=counts.extraCalls=0
    const info=gl.info.render,calls=info.calls,tris=info.triangles
    shadow=true
    try{return originalShadow.apply(this,args)}
    finally{shadow=false;counts.shadow=info.triangles-tris;counts.shadowCalls=info.calls-calls}
  }
  gl.renderBufferDirect=function(...args){
    if(shadow || !gl.getRenderTarget())return originalDraw.apply(this,args)
    const calls=gl.info.render.calls,tris=gl.info.render.triangles
    originalDraw.apply(this,args)
    counts.extra+=gl.info.render.triangles-tris;counts.extraCalls+=gl.info.render.calls-calls
  }
  return {counts,dispose(){gl.render=render;gl.shadowMap.render=originalShadow;gl.renderBufferDirect=originalDraw}}
}
