import {BufferGeometry,Material,Mesh,MeshStandardMaterial,Texture,type Object3D} from 'three'
import {shadowLayer} from './lod'
import type {Faction} from '../pieces'

type Snapshot={status:'loading'|'failed'}|{status:'ready';scene:Object3D}
const waiting:Snapshot={status:'loading'}
type Entry={state:Snapshot;listeners:Set<()=>void>;timer?:ReturnType<typeof setTimeout>}

function isTexture(value:unknown):value is Texture{return value instanceof Texture}
function isMesh(node:Object3D):node is Mesh<BufferGeometry,Material|Material[]>{return node instanceof Mesh}
function release(root:Object3D){
  const geometries=new Set<BufferGeometry>(),materials=new Set<Material>(),textures=new Set<Texture>()
  root.traverse(node=>{
    if(!isMesh(node))return
    geometries.add(node.geometry)
    for(const mat of [node.material].flat())materials.add(mat)
  })
  for(const mat of materials){
    const properties:unknown[]=Object.values(mat)
    for(const value of properties)if(isTexture(value))textures.add(value)
    mat.dispose()
  }
  geometries.forEach(g=>g.dispose())
  textures.forEach(t=>{t.dispose();const bitmap=t.source.data;if(typeof ImageBitmap!=='undefined' && bitmap instanceof ImageBitmap)bitmap.close()})
}

export function createAssetCache(load:(url:string)=>Promise<Object3D>){
  const entries=new Map<string,Entry>()
  return {
    read(url:string|null):Snapshot{return (url && entries.get(url)?.state)||waiting},
    subscribe(url:string|null,notify:()=>void){
      if(!url)return ()=>{}
      let entry=entries.get(url)
      if(!entry){
        const fresh:Entry={state:waiting,listeners:new Set()}
        entry=fresh;entries.set(url,fresh)
        const start=performance.now()
        load(url).then(scene=>{
          if(entries.get(url)!==fresh){release(scene);return}
          fresh.state={status:'ready',scene}
          if(import.meta.env.DEV)console.info('GLB ready',url,Math.round(performance.now()-start),'ms')
        },()=>{fresh.state={status:'failed'}}).finally(()=>fresh.listeners.forEach(fn=>fn()))
      }
      const current=entry
      clearTimeout(current.timer);current.listeners.add(notify)
      return ()=>{
        current.listeners.delete(notify)
        if(!current.listeners.size)current.timer=setTimeout(()=>{
          if(current.state.status==='ready')release(current.state.scene)
          entries.delete(url)
        },3000)
      }
    },
  }
}
export const assetCache=createAssetCache(async url=>{
  const {GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js')
  const loader=new GLTFLoader()
  if(url.includes('/lod/')){
    const {MeshoptDecoder}=await import('three/examples/jsm/libs/meshopt_decoder.module.js')
    loader.setMeshoptDecoder(MeshoptDecoder)
  }
  // Identical cache policy for baseline and LOD profiling runs.
  if(import.meta.env.DEV && new URLSearchParams(location.search).has('cold')){
    const start=performance.now(),response=await fetch(url,{cache:'no-store'})
    if(!response.ok)throw Error('Asset request failed: '+response.status)
    const bytes=await response.arrayBuffer(),downloaded=performance.now()
    const result=await loader.parseAsync(bytes,'')
    console.info('Cold GLB',url,JSON.stringify({bytes:bytes.byteLength,transferMs:Math.round(downloaded-start),parseMs:Math.round(performance.now()-downloaded)}))
    return result.scene
  }
  return (await loader.loadAsync(url)).scene
})

export function instantiate(source:Object3D,faction?:Faction){
  const object=source.clone(true)
  const proxy=object.getObjectByName('ShadowProxy')
  const variants=new Map<MeshStandardMaterial,MeshStandardMaterial>()
  object.traverse(node=>{
    if(!isMesh(node))return
    const hull=node===proxy || node.parent===proxy
    node.castShadow=!proxy || hull;node.receiveShadow=!hull
    if(hull){node.layers.set(shadowLayer);node.raycast=()=>{};return}
    if(!faction){node.raycast=()=>{};return}
    function tint(m:Material){
      if(!(m instanceof MeshStandardMaterial) || !['FactionSilk','WovenMantle','ScholarSilk','ScholarBrocade','SealLight'].includes(m.name))return m
      let variant=variants.get(m)
      if(!variant){
        variant=m.clone();if(m.name!=='SealLight')variant.color.set(faction==='red'?'#943b37':'#344653')
        variants.set(m,variant)
      }
      return variant
    }
    node.material=Array.isArray(node.material)?node.material.map(tint):tint(node.material)
  })
  return {object,dispose:()=>variants.forEach(m=>m.dispose())}
}
