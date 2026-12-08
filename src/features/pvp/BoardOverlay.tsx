import {useLayoutEffect,useMemo,useRef,type RefObject} from 'react'
import {useFrame} from '@react-three/fiber'
import {Matrix4,Vector3} from 'three'
import {toWorld,type Position} from '../../game/board'
import type {Faction} from '../../game/pieces'
import {bridgeLift} from '../../game/realm/quality'
import {squareName} from './arenaTargets'

export interface Marker {
 pos:Position
 label:string
 kind:'piece'|'move'|'attack'|'skill'
 actionable:boolean
 selected?:boolean
 glyph?:string
 faction?:Faction
}

interface MoveTrail {from:Position;to:Position}

export function ProjectBoardOverlay({markers,layer,previousMove,trail}: {markers:Marker[];layer:RefObject<HTMLDivElement|null>;
 previousMove?:MoveTrail|null;trail:RefObject<SVGLineElement|null>}){
 const point=useMemo(()=>new Vector3(),[])
 const previous=useMemo(()=>new Matrix4(),[])
 const matrix=useMemo(()=>new Matrix4(),[])
 const dirty=useRef(true)
 useLayoutEffect(()=>{dirty.current=true},[markers,previousMove])
 useFrame(({camera})=>{
  const nodes=layer.current?.children
  if(!nodes||nodes.length!==markers.length)return
  matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  if(!dirty.current&&previous.equals(matrix))return
  previous.copy(matrix);dirty.current=false

  const project=(pos:Position)=>{
   const [x,,z]=toWorld(pos)
   point.set(x,bridgeLift(x,z)+.12,z).applyMatrix4(matrix)
  }
  for(const [index,{pos}] of markers.entries()){
   project(pos)
   const node=nodes[index] as HTMLElement
   node.style.setProperty('left',(50+point.x*50)+'%')
   node.style.setProperty('top',(50-point.y*50)+'%')
   node.toggleAttribute('hidden',point.z< -1||point.z>1||Math.abs(point.x)>1||Math.abs(point.y)>1)
  }
  if(previousMove&&trail.current){
   const {from,to}=previousMove,line=trail.current
   for(const [index,pos] of [from,to].entries()){
    project(pos)
    line.setAttribute('x'+(index+1),(50+point.x*50)+'%')
    line.setAttribute('y'+(index+1),(50-point.y*50)+'%')
   }
  }
 })
 return null
}

export function BoardOverlay({markers,layer,previousMove,trail,coordinates,choose}: {markers:Marker[];layer:RefObject<HTMLDivElement|null>;
 previousMove?:MoveTrail|null;trail:RefObject<SVGLineElement|null>;coordinates:boolean;choose:(pos:Position,keyboard:boolean)=>void}){
 return <>
  {previousMove&&<svg className="arena-last-move" aria-hidden="true" data-from={squareName(previousMove.from)} data-to={squareName(previousMove.to)}>
   <line ref={trail}/>
  </svg>}
  <div ref={layer} className={'arena-markers'+(coordinates?' show-squares':'')}>
   {markers.map(({pos,label,kind,actionable,selected,glyph,faction})=>{
    const square=squareName(pos)
    const classes='arena-marker '+kind
    const content=<>{glyph&&<span aria-hidden="true" className="arena-marker-glyph">{glyph}</span>}
     <span aria-hidden="true" className="arena-marker-label">{label} {square}</span></>
    return actionable?<button type="button" key={square} className={classes} data-faction={faction} aria-label={label+' '+square}
     aria-current={selected||undefined}
     onClick={event=>choose(pos,event.detail===0)}>{content}</button>
     :<span key={square} className={classes} data-faction={faction} aria-hidden="true">{content}</span>
   })}
  </div>
 </>
}
