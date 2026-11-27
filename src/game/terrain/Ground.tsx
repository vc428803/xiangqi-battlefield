import { useEffect,useMemo } from 'react'
import { makeTexture } from '../texture'
import { positions,toWorld } from '../board'
import { randomStream,valley } from './map'

const {width,depth,channel} = valley
const length = (depth-channel)/2

function field(sign: number,debug: boolean) {
  const scale=125, center=sign*(channel+length)/2
  return makeTexture(Math.round(width*scale),Math.round(length*scale),ctx=>{
    ctx.scale(scale,scale)
    ctx.translate(width/2,length/2-center)
    const rng=randomStream(valley.seed+(sign+1))
    ctx.fillStyle='#84935f'
    ctx.fillRect(-width/2,-depth/2,width,depth)
    for(let i=0;i<14000;i++) {
      ctx.fillStyle=i%2?'rgba(195,185,124,.17)':'rgba(72,98,57,.12)'
      const x=(rng()-.5)*width,z=center+(rng()-.5)*length
      ctx.beginPath()
      ctx.ellipse(x,z,.018+rng()*.21,.012+rng()*.11,rng()*3,0,Math.PI*2)
      ctx.fill()
    }
    for(const x of valley.bridges) {
      ctx.fillStyle='#a69a76'
      ctx.fillRect(x-.24,center-length/2,.48,length)
      for(let i=0;i<24;i++){
        ctx.fillStyle=i%3?'#aaa78a':'#979981'
        ctx.fillRect(x-.21,center-length/2+i*.28,.42,.25)
      }
    }
    function stroke(x:number,z:number,a:number,b:number) {
      ctx.beginPath(); ctx.moveTo(x,z); ctx.lineTo(a,b); ctx.stroke()
    }
    ctx.strokeStyle='rgba(51,65,40,.48)'
    ctx.lineWidth=.016
    for(const p of positions.filter(p=>sign*toWorld(p)[2]>0)) {
      const [x,,z]=toWorld(p)
      if(p.column===0) stroke(x,z,4,z)
      if(p.column===0 && (p.row===0 || p.row===5))
        for(let c=-4;c<=4;c++) stroke(c,z,c,z+4)
      ctx.fillStyle='#556444'
      ctx.fillRect(x-.028,z-.028,.056,.056)
      if(debug) {
        ctx.fillStyle='#242e22'; ctx.font='bold .17px monospace'
        ctx.fillText([p.column,p.row].join(','),x+.15,z+sign*.34)
      }
    }
    stroke(-1,sign*4.5,1,sign*2.5); stroke(1,sign*4.5,-1,sign*2.5)
    ctx.fillStyle='#eee2b4'; ctx.font='bold .25px serif'
    ctx.fillText(sign<0?'楚 河':'漢 界',sign*1.55,sign*.66+.08)
  })
}

export function Bank({sign,debug}:{sign:number;debug:boolean}) {
  const texture=useMemo(()=>field(sign,debug),[sign,debug])
  useEffect(()=>()=>texture.dispose(),[texture])
  return <group position={[0,0,sign*(channel+length)/2]}>
    <mesh position={[0,-.18,0]} receiveShadow><boxGeometry args={[width,.36,length]}/><meshStandardMaterial color="#826c50"/></mesh>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,.0005,0]} receiveShadow>
      <planeGeometry args={[width,length]}/><meshStandardMaterial map={texture}/>
    </mesh>
  </group>
}
