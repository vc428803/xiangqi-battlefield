import {CircleGeometry,InstancedMesh,LatheGeometry,MeshBasicMaterial,MeshStandardMaterial,Vector2} from 'three'
import {boardFurniture} from '../../src/game/cultivation/boardFurniture'
import {classes} from '../../src/game/cultivation/classes'
import {plaqueCell,roles,type registry} from '../../src/game/cultivation/pieceBatch'
import {makeTexture} from '../../src/game/texture'
import type {Faction} from '../../src/game/pieces'

function stone(side:Faction){
  const mat=new MeshStandardMaterial({roughness:.54,metalness:.1})
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 carved;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncarved=position;')
    s.fragmentShader='varying vec3 carved;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float r=length(carved.xz), a=atan(carved.x,carved.z), y=carved.y;
      float phase=carved.x*57.+carved.z*37.+3.7*sin(carved.z*18.+sin(carved.x*27.))+.28*sin(carved.z*113.);
      float vein=smoothstep(.90,1.,cos(phase));
      float gold=max(1.-smoothstep(.0007,.0022,abs(y-.014)),1.-smoothstep(.001,.0025,abs(y-.059)));
      float top=smoothstep(.076,.082,y);
      gold=max(gold,top*(1.-smoothstep(.001,.0025,min(abs(r-.322),abs(r-.349)))));
      float scroll=abs(r-.335-.006*cos(a*24.)-.003*sin(a*48.));
      gold=max(gold,top*(1.-smoothstep(.0006,.0017,scroll)));
      float gem=top*(1.-smoothstep(.65,1.,abs(r-.288)/.009+abs(sin(a*4.))/.115));
      vec3 slate=mix(vec3(.016,.033,.034),vec3(.062,.086,.074),.48*vein);
      if(y>.021 && y<.045)slate=mix(slate,FACTION,.76);
      diffuseColor.rgb=mix(mix(slate,vec3(.49,.29,.083),gold),vec3(.08,.32,.26),gem);
    `.replace('FACTION',side==='red'?'vec3(.25,.035,.025)':'vec3(.026,.055,.082)'))
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.58,.29,max(gold,gem));')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=.07+.70*gold;')
  }
  mat.customProgramCacheKey=()=>side
  return mat
}
export function furniture(refined:boolean,contact:boolean,compact=false){
  const kit=boardFurniture(),materials:MeshStandardMaterial[]=[]
  if(refined){
    const profile=[[.001,.001],[.326,.001],[.352,.007],[.369,.014],[.362,.022],[.353,.027],[.353,.043],[.37,.053],[.37,.060],[.356,.065],[.353,.078],[.348,.084],[.001,.084]]
    for(const side of ['red','black'] as const){
      const m=kit[side];m.geometry.dispose()
      m.geometry=new LatheGeometry(profile.filter((_,i)=>!compact||[0,2,3,4,6,8,11,12].includes(i)).map(([r,y])=>new Vector2(r,y)),compact?30:80)
      m.material=stone(side);materials.push(m.material);m.receiveShadow=true
    }
    const tex=kit.plaques.material.map!,canvas=tex.image as HTMLCanvasElement,ctx=canvas.getContext('2d')!
    for(const faction of ['red','black'] as const)for(const type of roles){
      const cell=plaqueCell({type,faction});ctx.save();ctx.translate(cell%4*320,Math.floor(cell/4)*100)
      ctx.fillStyle=faction==='red'?'#522e29':'#233840';ctx.fillRect(0,0,320,100)
      for(const inset of [4,11]){ctx.strokeStyle=inset===4?'#b49a61':'#786445';ctx.lineWidth=inset===4?4:2;ctx.strokeRect(inset,inset,320-2*inset,100-2*inset)}
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 54px "Microsoft JhengHei", serif';ctx.fillStyle='#ecdaac';ctx.fillText(classes[type][1],160,51)
      for(const x of [27,293]){ctx.beginPath();ctx.moveTo(x,37);ctx.lineTo(x+7,50);ctx.lineTo(x,63);ctx.lineTo(x-7,50);ctx.closePath();ctx.fill()}
      ctx.restore()
    }
    tex.needsUpdate=true
  }
  const shade=contact?makeTexture(128,128,c=>{const g=c.createRadialGradient(64,64,20,64,64,64);g.addColorStop(0,'rgba(21,29,28,.48)');g.addColorStop(.72,'rgba(21,29,28,.30)');g.addColorStop(1,'rgba(21,29,28,0)');c.fillStyle=g;c.fillRect(0,0,128,128)}):null
  const ao=shade?new InstancedMesh(new CircleGeometry(.48,48).rotateX(-Math.PI/2).translate(0,.002,0),new MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}),32):null
  if(ao){ao.frustumCulled=false;ao.raycast=()=>{}}
  function update(entries:ReturnType<typeof registry>){
    kit.update(entries.anchors.values(),entries.visible)
    if(!ao)return
    let slot=0
    for(const a of entries.anchors.values())ao.setMatrixAt(slot++,a.body.matrixWorld)
    ao.count=slot;ao.instanceMatrix.needsUpdate=true
  }
  return {kit,ao,update,dispose(){kit.dispose();materials.forEach(m=>m.dispose());if(ao){ao.geometry.dispose();ao.material.dispose();ao.dispose()}shade?.dispose()}}
}
