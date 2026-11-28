import {useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {useVisualPool} from '../visualPool'
import {SphereGeometry,RingGeometry,MeshBasicMaterial,type Group} from 'three'
import {useGameStore,MOVE_MS,ANIMATION_MS} from '../../store/gameStore'
import type {Unit} from './unitStats'
import type {SkillId} from './skills'

const colors:Record<SkillId,string>={COMMAND_AURA:'#ffd059',IRON_GUARD:'#91d5ff',HEAVY_STOMP:'#ddb080',
  ARMOR_BREAK:'#ff6045',CAVALRY_CHARGE:'#b6fff5',AREA_BOMBARDMENT:'#ff962e',DEFENSIVE_FORMATION:'#83bcc9'}
export function SkillEffects({piece}:{piece:Unit}) {
  const cultivation=useGameStore(s=>s.match.rules==='CULTIVATION')
  const results=useGameStore(s=>s.match.resolutionResults)
  const matches=results.filter(r=>r.order.type==='SKILL' && (
    (r.order.skillId==='CAVALRY_CHARGE' && r.moved && r.order.pieceId===piece.id) ||
    (!r.error && (['IRON_GUARD','ARMOR_BREAK','AREA_BOMBARDMENT'].includes(r.order.skillId)
      ?r.affected?.includes(piece.id):r.order.pieceId===piece.id))))
  return <>{matches.map(({order})=>order.type==='SKILL' && <Pulse key={order.id} id={order.skillId} robeWard={cultivation && order.skillId==='DEFENSIVE_FORMATION'}
    trail={[order.from.column-order.to.column,order.from.row-order.to.row]}/>)}</>
}
function Pulse({id,trail,robeWard}:{id:SkillId;robeWard:boolean;trail:[number,number]}) {
  const ref=useRef<Group>(null)
  const charge=id==='CAVALRY_CHARGE', shield=id==='IRON_GUARD'||id==='DEFENSIVE_FORMATION'
  const pool=useVisualPool()
  const dome=shield?pool.get('shield-dome',()=>new SphereGeometry(.63,12,8,0,Math.PI*2,0,Math.PI/2)):undefined
  const glow=shield?pool.get('shield-'+id,()=>new MeshBasicMaterial({color:colors[id],transparent:true,opacity:.34,depthWrite:false})):undefined
  useFrame(()=>{
    if(!ref.current) return
    const elapsed=performance.now()-useGameStore.getState().animationStart
    const t=charge?elapsed/MOVE_MS:(elapsed-MOVE_MS)/(ANIMATION_MS-MOVE_MS)
    ref.current.visible=t>=0 && t<1
    ref.current.scale.setScalar(shield?.75+.1*Math.sin(t*Math.PI):.35+t*(id==='COMMAND_AURA'?2.5:1.2))
    if(charge) ref.current.position.set(trail[0]*.18*Math.sin(Math.PI*t),.12,trail[1]*.18*Math.sin(Math.PI*t))
    ref.current.rotation.y=t*2
  })
  return <group ref={ref} visible={false} position={[0,.12,0]}>
    {shield?<mesh name="Ward" dispose={null} geometry={dome} material={glow}/>:<mesh rotation={[-Math.PI/2,0,0]}>
      {id==='ARMOR_BREAK'?<octahedronGeometry args={[.48,0]}/>:<ringGeometry args={[.72,1,charge?12:32]}/>}
      <meshBasicMaterial color={colors[id]} transparent opacity={shield?.34:.6} depthWrite={false} wireframe={id==='ARMOR_BREAK'}/>
    </mesh>}{robeWard && <mesh raycast={()=>null} rotation={[-Math.PI/2,0,0]} position={[0,.04,0]}><primitive attach="geometry" object={pool.get('ward-rim',()=>new RingGeometry(.51,.54,32))}/><primitive attach="material" object={pool.get('ward-rim-material',()=>new MeshBasicMaterial({color:'#c4dfd4'}))}/></mesh>}</group>
}
