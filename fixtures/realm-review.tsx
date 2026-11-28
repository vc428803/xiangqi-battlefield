import {Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {OrbitControls} from '@react-three/drei'
import {Group,Vector3} from 'three'
import {ArtContext} from '../src/game/assets/catalog'
import {PieceBatch,registry,roles} from '../src/game/cultivation/pieceBatch'
import {classes} from '../src/game/cultivation/classes'
import {CultivatorStudio} from '../src/game/cultivation/CultivatorStudio'
import {initialPieces,type Piece,type Faction} from '../src/game/pieces'
import {PieceModel} from '../src/game/PieceModel'
import {toWorld} from '../src/game/board'
import {realmCamera} from '../src/game/realm/framing'
import {Realm} from '../src/game/realm/Realm'
import {Lighting} from '../src/game/realm/Lighting'
import {furniture} from './art032/furniture'
import {Portrait} from './art032/Portrait'
import {ArtLight} from './art032/ArtLight'
import {Candidate,TrialMeter} from './art033/Trial'
import {trialRound} from './art033/round'
import {CombatEffects} from '../src/game/commands/CombatEffects'
import {VisualPool,visualPool} from '../src/game/visualPool'
import {useGameStore} from '../src/store/gameStore'
import {Measurement} from './art032/Measurement'

import {PaintedActors} from './ink/PaintedActors'
import {cuePhase,demo} from './ink/angles'
import {Spell} from './ink/Spell'

const ink=location.pathname.endsWith('/spirit-master.html')
const q=new URLSearchParams(location.search),mode=q.get('mode')??(ink?'C':'D'),view=q.get('view')??'board'
const depth=ink&&view==='depth'?q.get('layer'):null
const board=view==='board',faction:Faction=q.get('side')==='black'?'black':'red'
const reviewLOD=location.pathname.endsWith('/lod-master.html')
const painted=ink && mode==='C'
const stress=painted && q.get('stress')==='32'
const directions=q.get('angles')==='4'?4:8
const requestedQuality=reviewLOD?q.get('quality'):null
const quality=requestedQuality==='low'||requestedQuality==='high'?requestedQuality:'standard'
const candidate=reviewLOD && (mode==='C'||mode==='D')
const modern=(!ink&&!reviewLOD&&mode==='C')||mode==='D',enhanced=mode==='D',bloom=q.get('bloom')==='on'
type Registry=ReturnType<typeof registry>
function Figure({p,pos,entries,select,selected}:{p:Piece;pos:[number,number,number];entries:Registry;select:(id:string)=>void;selected:boolean}){
  const ref=useRef<Group>(null)
  const unit=useGameStore(s=>reviewLOD&&board?s.match.pieces.find(u=>u.id===p.id):undefined)
  useLayoutEffect(()=>unit?undefined:entries.register({piece:p,body:ref.current!,health:1}),[entries,p,unit])
  useFrame(()=>{
    if(!painted||!ref.current)return
    const delta=demo.id===p.id?cuePhase(performance.now()*.001-demo.start).travel:0
    ref.current.position.z=pos[2]+(p.faction==='red'?-1:1)*delta*(board?1:.13)
  },-2)
  const sprite=painted&&(p.type==='GENERAL'||stress)
  const model=sprite?null:p.type==='GENERAL'&&candidate?<Candidate piece={p} gallery={!board}/>:p.type==='GENERAL'&&mode!=='A'?<Portrait faction={p.faction} gallery={!board}/>:<PieceModel piece={p} rules="CULTIVATION" portrait={!board}/>
  return <group ref={ref} position={pos} onClick={e=>{e.stopPropagation();select(p.id)}}>
    {unit?<CombatEffects piece={unit}>{model}</CombatEffects>:model}
    {sprite&&<Spell id={p.id}/>}
    {selected&&<mesh position-y={.012} rotation-x={-Math.PI/2}><ringGeometry args={[.391,.414,64]}/><meshBasicMaterial color="#f6d27c"/></mesh>}
  </group>
}
function Bases({entries,select}:{entries:Registry;select:(id:string)=>void}){
  const art=useMemo(()=>furniture(modern,enhanced||ink,reviewLOD),[])
  useEffect(()=>()=>art.dispose(),[art])
  useFrame(()=>art.update(entries))
  return <>{(['red','black'] as const).map(side=><primitive key={side} object={art.kit[side]} dispose={null}
    onClick={(e:{instanceId?:number;stopPropagation:()=>void})=>{const id=entries.pick(side,e.instanceId);if(id){e.stopPropagation();select(id)}}}/>)}
    <primitive object={art.kit.plaques} dispose={null} raycast={()=>null}/>{board&&<primitive object={art.kit.hp} dispose={null} raycast={()=>null}/>}
    {art.ao&&<primitive object={art.ao} dispose={null}/>}</>
}
function Scene({select,selected}:{select:(id:string)=>void;selected:string}){
  const entries=useMemo(()=>registry(),[]),{camera,size}=useThree()
  const pool=useMemo(()=>visualPool(),[])
  useEffect(()=>()=>pool.dispose(),[pool])
  const [orbit,setOrbit]=useState(false)
  useEffect(()=>{
    if(!reviewLOD&&!ink)return
    const rotate=()=>setOrbit(v=>!v)
    window.addEventListener('trial-orbit',rotate);window.addEventListener('trial-round',trialRound)
    return ()=>{window.removeEventListener('trial-orbit',rotate);window.removeEventListener('trial-round',trialRound)}
  },[])
  const fit=useMemo(()=>{
    if(board)return realmCamera(size.width/size.height,48)
    const height=view==='face'?.766:view==='halo'?.75:view==='base'?.07:.46
    const target=new Vector3(0,height,view==='face'?.042:0)
    const distance=view==='roles'?Math.max(1.4,6.4*size.height/size.width/.84):view==='face'?.27:view==='halo'?.39:view==='base'?1.05:1.55
    return {target,position:target.clone().add(new Vector3(view==='halo'?.18:distance*.08,distance*(view==='base'?.60:.17),distance))}
  },[size])
  useLayoutEffect(()=>{camera.position.copy(fit.position);camera.lookAt(fit.target)},[camera,fit])
  const pieces=useMemo(()=>depth?initialPieces.filter(p=>p.type==='GENERAL'&&(depth==='both'||depth===p.faction)):board?initialPieces:view==='roles'?roles.map(type=>initialPieces.find(p=>p.type===type&&p.faction===faction)!):[initialPieces.find(p=>p.type==='GENERAL'&&p.faction===faction)!],[])
  return <><OrbitControls minPolarAngle={ink?.59:undefined} maxPolarAngle={ink?1.52:undefined} autoRotate={orbit} target={fit.target} enableDamping={false} makeDefault/>
    {board?<Realm debug={false} hints={false} quality={quality}/>:<><color attach="background" args={['#29363a']}/><fog attach="fog" args={['#29363a',3.5,10]}/><mesh receiveShadow rotation-x={-Math.PI/2} position-y={-.003}><planeGeometry args={[200,200]}/><meshStandardMaterial color="#334044" roughness={.82}/></mesh></>}
    {enhanced?<ArtLight gallery={!board}/>:<Lighting realm quality={quality}/>}
    <VisualPool.Provider value={pool}><PieceBatch.Provider value={entries}><CultivatorStudio idle={false}>
    {pieces.map((p,i)=><Figure key={p.id} p={p} entries={entries} selected={selected===p.id} select={select} pos={depth?(p.faction==='red'?[0,0,.13]:[.09,0,-.13]):board?toWorld(p.position):[(i-(pieces.length-1)/2)*.82,0,0]}/>)}
    {painted&&<PaintedActors entries={entries} gallery={!board} stress={stress} selected={selected} select={select} directions={directions}/>}
    <Bases entries={entries} select={select}/></CultivatorStudio></PieceBatch.Provider></VisualPool.Provider>{reviewLOD||ink?<TrialMeter/>:<Measurement bloom={bloom}/>}</>
}
export function Review(){
  const [selected,select]=useState('')
  const picked=initialPieces.find(p=>p.id===selected)
  function control(label:string,key:string,list:Record<string,string>,value:string){return <label>{label} <select value={value} onChange={e=>{q.set(key,e.target.value);location.search=q.toString()}}>{Object.entries(list).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
  const play=()=>{demo.id=board?(picked?.type==='GENERAL'?picked.id:'red-GENERAL-4'):faction+'-GENERAL-4';demo.start=performance.now()*.001;select(demo.id)}
  return <><header>{control('版本','mode',ink?{A:'A 正式 3D',B:'B 第六版 3D',C:'C 繪製掌門'}:{A:'A 正式美術',B:'B 第六版掌門',C:reviewLOD?'C 候選 LOD':'C 青石底座',D:'D 仙域光影'},mode)}
    {control('鏡位','view',{board:'正式棋盤',full:'Gallery 全身',face:'臉部',halo:'金環髮冠',base:'底座',roles:'七職業'},view)}
    {!board&&control('陣營','side',{red:'紅方',black:'黑方'},faction)}
    {ink&&<button onClick={()=>window.dispatchEvent(new Event('trial-orbit'))}>旋轉</button>}
    {painted&&<button onClick={play}>動作演示</button>}
    {painted&&control('方向','angles',{4:'四向',8:'八向'},String(directions))}
    {candidate&&control('細節','lod',{auto:'自動',0:'LOD 0',1:'LOD 1',2:'LOD 2'},q.get('lod')??'auto')}
    {enhanced&&!reviewLOD&&control('輝光','bloom',{off:'關',on:'微量'},bloom?'on':'off')}
    {picked&&<output>{picked.faction==='red'?'紅':'黑'}方 · {classes[picked.type][1]} ({picked.position.column}, {picked.position.row})</output>}</header>
    <Canvas shadows="percentage" dpr={1} camera={{fov:48}} onPointerMissed={()=>select('')}><ArtContext.Provider value={{quality,detail:board?(quality==='low'?2:1):0,gate:true,master:true}}>
      <Suspense fallback={null}><Scene select={select} selected={selected}/></Suspense></ArtContext.Provider></Canvas></>
}
if(import.meta.env.DEV && reviewLOD)useGameStore.getState().restart('CULTIVATION')
if(import.meta.env.DEV)createRoot(document.getElementById('root')!).render(<Review/>)
