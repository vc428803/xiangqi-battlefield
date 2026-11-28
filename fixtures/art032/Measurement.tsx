import {useFrame,useThree} from '@react-three/fiber'
import {useEffect,useMemo,useRef} from 'react'
import {Vector2,type WebGLRenderer} from 'three'
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js'
function beginFrame(gl:WebGLRenderer){gl.info.autoReset=false;gl.info.reset()}
export function Measurement({bloom}:{bloom:boolean}){
  const {gl,scene,camera,size}=useThree()
  const pipeline=useMemo(()=>{
    if(!bloom)return null
    const composer=new EffectComposer(gl)
    const passes=[new RenderPass(scene,camera),new UnrealBloomPass(new Vector2(512,256),.12,.25,1.2),new OutputPass()]
    passes.forEach(p=>composer.addPass(p))
    return {composer,passes}
  },[gl,scene,camera,bloom])
  useEffect(()=>{pipeline?.composer.setSize(size.width,size.height)},[pipeline,size])
  useEffect(()=>()=>{pipeline?.passes.forEach(p=>p.dispose());pipeline?.composer.dispose()},[pipeline])
  const sample=useRef({frames:[] as number[],start:0})
  useFrame((_state,dt)=>{
    beginFrame(gl)
    if(pipeline)pipeline.composer.render(dt);else gl.render(scene,camera)
    const el=document.documentElement
    el.dataset.ready='yes'
    if(el.dataset.measure==='start'){sample.current={frames:[],start:performance.now()};el.dataset.measure='sampling';return}
    if(el.dataset.measure!=='sampling')return
    const s=sample.current;s.frames.push(dt*1000)
    if(s.frames.length<90)return
    const frames=s.frames.sort((a,b)=>a-b)
    el.dataset.result=JSON.stringify({frames:frames.length,fps:90000/(performance.now()-s.start),p95Ms:frames[Math.floor(frames.length*.95)],calls:gl.info.render.calls,triangles:gl.info.render.triangles,geometries:gl.info.memory.geometries,textures:gl.info.memory.textures})
    el.dataset.measure='done'
  },1)
  return null
}
