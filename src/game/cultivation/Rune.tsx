import {useMemo,useEffect} from 'react'
import {makeTexture} from '../texture'
import {useGameStore} from '../../store/gameStore'
import type {Unit} from '../commands/unitStats'
import {cultivatorStatus} from './status'

const styles={select:['#abf3da','◇'],move:['#9df4df','·'],attack:['#ff766b','×'],skill:['#d9a3ff','✧'],
  node:['#eaca76','▱'],bound:['#85e8ea','封'],buff:['#f0d197','+'],cooldown:['#adb3ef','◷']} as const
export type RuneKind=keyof typeof styles
export function Rune({kind,radius=.49,y=.105}:{kind:RuneKind;radius?:number;y?:number}){
  const texture=useMemo(()=>makeTexture(128,128,ctx=>{
    const [color,glyph]=styles[kind]
    ctx.translate(64,64);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=3
    for(const r of [51,59]){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke()}
    ctx.font='bold 20px serif';ctx.textAlign='center';ctx.textBaseline='middle'
    for(let i=0;i<4;i++){ctx.fillText(glyph,0,-50);ctx.rotate(Math.PI/2)}
    if(kind==='select'){ctx.strokeStyle='#ffd788';ctx.strokeRect(-37,-37,74,74)}
    if(kind==='move'){ctx.rotate(Math.PI/4);ctx.strokeRect(-19,-19,38,38)}
  }),[kind])
  useEffect(()=>()=>texture.dispose(),[texture])
  return <mesh raycast={()=>null} position={[0,y,0]} rotation={[-Math.PI/2,0,0]}>
    <planeGeometry args={[radius*2,radius*2]}/><meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false}/>
  </mesh>
}
export function StatusIndicators({piece,selected}:{piece:Unit;selected:boolean}){
  const m=useGameStore(s=>s.match),status=cultivatorStatus(m,piece)
  return <>{status.node && <Rune kind="node" radius={.46}/>}
    {status.buffs.length>0 && <Rune kind="buff" y={.82} radius={.16}/>}
    {selected && status.cooldown>0 && <Rune kind="cooldown" radius={.19} y={.91}/>}</>
}
