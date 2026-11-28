import {useMemo,useEffect} from 'react'
import {useGLTF,useTexture} from '@react-three/drei'
import {CanvasTexture,Mesh,MeshPhysicalMaterial,MeshStandardMaterial,RepeatWrapping,SRGBColorSpace} from 'three'
import type {Faction} from '../../src/game/pieces'

export function Portrait({faction,gallery}:{faction:Faction;gallery:boolean}){
  const {scene}=useGLTF('/fixtures/art03_1-local/'+(gallery?'d-gallery':'d')+'.glb')
  const pattern=useTexture('/art/source/art03/court-brocade.png')
  const cloth=useMemo(()=>{
    const image=pattern.image as HTMLImageElement
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height
    const ctx=canvas.getContext('2d')!
    ctx.drawImage(image,0,0)
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
    const base=faction==='red'?[114,42,40]:[49,68,80],thread=[169,132,76]
    for(let i=0;i<pixels.data.length;i+=4){
      const weight=pixels.data[i]!/255*.80
      for(let c=0;c<3;c++)pixels.data[i+c]=base[c]!+(thread[c]!-base[c]!)*weight
    }
    ctx.putImageData(pixels,0,0)
    const t=new CanvasTexture(canvas);t.colorSpace=SRGBColorSpace;t.flipY=false;t.channel=1;t.wrapS=t.wrapT=RepeatWrapping
    return t
  },[pattern,faction])
  useEffect(()=>()=>cloth.dispose(),[cloth])
  const {root,materials}=useMemo(()=>{
    const root=scene.clone(true),materials=new Map<MeshStandardMaterial,MeshPhysicalMaterial>()
    function finish(src:MeshStandardMaterial){
      let m=materials.get(src);if(m)return m
      m=new MeshPhysicalMaterial({color:src.color,roughness:src.roughness,metalness:src.metalness,side:src.side})
      const name=src.name
      if(/Garnet|Oxide silk|Ivory|silk/i.test(name)){
        m.sheen=.56;m.sheenRoughness=.57;m.sheenColor.set('#b19481');m.roughness=.54
        if(faction==='black' && /Garnet|Oxide silk/i.test(name)){m.color.set('#364955');m.sheenColor.set('#849ca7')}
        if(/Garnet|Oxide silk/i.test(name)){m.map=cloth;m.color.set('#ffffff')}
      }else if(/Skin|dermal/i.test(name)){m.roughness=.54;m.specularIntensity=.33}
      else if(/hair|strands|beard/i.test(name)){m.roughness=.48;m.sheen=.28;m.sheenColor.set('#655552')}
      else if(/Jade/i.test(name)){m.clearcoat=.55;m.clearcoatRoughness=.22}
      else if(/gold|thread|bronze|halo/i.test(name)){m.metalness=.74;m.roughness=.32}
      materials.set(src,m);return m
    }
    root.traverse(o=>{if(o instanceof Mesh){const m=o.material as MeshStandardMaterial|MeshStandardMaterial[]
      o.material=Array.isArray(m)?m.map(finish):finish(m);o.castShadow=true;o.receiveShadow=true}})
    return {root,materials}
  },[scene,faction,cloth])
  useEffect(()=>()=>materials.forEach(m=>m.dispose()),[materials])
  return <primitive object={root} dispose={null} scale={.786/1.91} position={[0,.085,0]} rotation={[0,gallery?.08:faction==='red'?Math.PI+.22:.22,0]}/>
}
