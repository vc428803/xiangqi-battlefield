import {Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {Canvas,useThree} from '@react-three/fiber'
import {Group,OrthographicCamera} from 'three'
import {Battlefield} from '../../src/game/Battlefield'
import {classes} from '../../src/game/cultivation/classes'
import {roles,registry} from '../../src/game/cultivation/pieceBatch'
import {Plinths} from './Plinths'
import {PieceBatch} from '../../src/game/cultivation/pieceBatch'
import {PieceModel} from '../../src/game/PieceModel'
import {initialPieces,type PieceType,type Faction} from '../../src/game/pieces'
import {DetailProvider} from '../../src/game/assets/DetailProvider'
import {CultivatorStudio} from '../../src/game/cultivation/CultivatorStudio'
import {startScene,playScene,type Scene} from './replay'
import {ANIMATION_MS,useGameStore} from '../../src/store/gameStore'
import {CommandPanel} from '../../src/game/commands/CommandPanel'
import {SkillHintContext,type SkillDraft} from '../../src/game/cultivation/SkillHints'
import {PaintedActors} from '../ink/PaintedActors'
import {TrialMeter} from '../art033/Trial'
import '../../src/styles.css'
import './review.css'

const q=new URLSearchParams(location.search)
const available=Object.keys(import.meta.glob('./atlas/*/cardinal-red.webp')).map(path=>path.split('/')[2] as PieceType)
const scenario=q.get('replay') as Scene|null
const versions={new:'八向繪像',old:'原版七職',previous:'前版掌門',master:'修正版掌門'}
type Entries=ReturnType<typeof registry>
type Version=keyof typeof versions
function slots(version:Version){return version==='new'?available:(version==='previous'||version==='master')?['GENERAL' as const]:[]}
function Actors({entries,select,version,gallery=false,types=slots(version)}:{entries:Entries;select:(id:string)=>void;version:Version;gallery?:boolean;types?:PieceType[]}) {
  const selected=useGameStore(s=>s.selectedUnitId)
  return <>{types.map(type=><PaintedActors key={type} role={version==='new'||version==='master'?type:undefined} entries={entries} gallery={gallery} stress={false} selected={selected??''} select={select} directions={8}/>)}</>
}
function Exhibit({type,side,entries,x,painted}:{type:PieceType;side:Faction;entries:Entries;x:number;painted:boolean}){
  const ref=useRef<Group>(null)
  const piece=initialPieces.find(p=>p.type===type&&p.faction===side)!
  useLayoutEffect(()=>entries.register({piece,body:ref.current!,health:1}),[piece,entries])
  return <group ref={ref} position-x={x}>{!painted&&<PieceModel rules="CULTIVATION" portrait piece={piece}/>}</group>
}
function setZoom(camera:OrthographicCamera,zoom:number){camera.zoom=zoom}
function Studio({side,version,focus,direction}:{side:Faction;version:Version;focus:PieceType|null;direction:number}){
  const entries=useMemo(()=>registry(),[]),{camera,size}=useThree()
  const types=focus?[focus]:roles
  const sprites=slots(version).filter(t=>types.includes(t))

  useLayoutEffect(()=>{
    const cam=camera as OrthographicCamera
    setZoom(cam,Math.min(size.height/(focus ? .98 : 1.03),size.width/(focus?1.04:5.05)))
    cam.position.set(0,1.65,6);cam.lookAt(0,.49,0);cam.updateProjectionMatrix()
  },[size,camera,focus])

  return <><ambientLight intensity={1.7}/><directionalLight position={[-2,4,3]} intensity={2.1}/>
    <PieceBatch.Provider value={entries}><group>{types.map((t,i)=><group key={t} position-x={(i-(types.length-1)/2)*.71} rotation-y={-direction*Math.PI/4}>
      <Exhibit type={t} side={side} entries={entries} x={0} painted={sprites.includes(t)}/>
    </group>)}</group><Actors version={version} entries={entries} gallery types={sprites} select={()=>{}}/>
    <Plinths entries={entries} gallery choose={()=>{}}/></PieceBatch.Provider></>
}
const settings={quality:'standard' as const,gate:true,master:true,advisor:true,sword:true,rider:true,wanderer:true}
export function Review(){
  const [gallery,showGallery]=useState(q.get('view')==='gallery'),[side,setSide]=useState<Faction>(q.get('side')==='black'?'black':'red')
  const [version,setVersion]=useState<Version>(q.get('version')==='master'?'master':q.get('version')==='old'?'old':q.get('version')==='previous'?'previous':'new')
  const [focus,setFocus]=useState<PieceType|null>(roles.find(r=>r===q.get('role'))??null),[direction,turn]=useState(0)
  const hero=focus??'GENERAL'
  const [draft,setDraft]=useState<SkillDraft>(null)
  const [desk,commands]=useState(false)
  const match=useGameStore(s=>s.match)
  const selected=useGameStore(s=>s.selectedUnitId)
  const handoff=useGameStore(s=>s.handoff)
  useEffect(()=>{document.documentElement.dataset.selected=selected??''},[selected])
  useEffect(()=>{document.documentElement.dataset.phase=match.phase;document.documentElement.dataset.outcome=JSON.stringify({phase:match.phase,dead:match.pieces.filter(p=>!p.alive).map(p=>p.id),formations:match.formations.map(f=>f.status)})},[match])
  useEffect(()=>{
    if(!scenario)return
    const replay=()=>{
      const m=playScene(startScene(scenario),scenario)
      const start=performance.now()
      useGameStore.setState({match:m,animationStart:start,selectedUnitId:null})
      document.documentElement.dataset.replayResult=JSON.stringify(m.resolutionResults.map(r=>({piece:r.order.pieceId,action:r.order.type==='SKILL'?r.order.skillId:r.order.type,moved:r.moved,damage:r.damage,error:r.error})))

    }
    window.addEventListener('sects-replay',replay)
    return ()=>window.removeEventListener('sects-replay',replay)
  },[])
  useEffect(()=>{
    if(match.phase!=='RESOLVING')return
    const start=useGameStore.getState().animationStart
    const timer=window.setTimeout(()=>useGameStore.getState().complete(start),Math.max(0,start+ANIMATION_MS-performance.now())+25)
    return ()=>window.clearTimeout(timer)
  },[match.phase])
  return <SkillHintContext.Provider value={{draft,setDraft}}><main className={'sects '+(gallery?'studio':'field')}><header><div><small>弈道 ／ 仙域</small><h1>{gallery?'七修圖錄':'宗門演武場'}</h1></div><nav>
    <button onClick={()=>showGallery(!gallery)}>{gallery?'返回棋盤':'七修圖錄'}</button><select aria-label="美術版本" value={version} onChange={e=>setVersion(e.target.value as Version)}>{Object.entries(versions).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
    {gallery?<><button onClick={()=>setSide(side==='red'?'black':'red')}>{side==='red'?'朱砂 · 紅方':'青墨 · 黑方'}</button><button onClick={()=>turn((direction+1)%8)}>轉向 {direction*45}°</button></>:<><button onClick={()=>commands(!desk)}>作戰指令</button>{scenario&&<button onClick={()=>window.dispatchEvent(new Event('sects-replay'))}>重播結算</button>}</>}
    </nav></header>{gallery&&<section className="folio"><article><small>{side==='red'?'朱砂宗':'青墨宗'} ／ {classes[hero][2]}</small><h2>{classes[hero][1]}</h2><p>{classes[hero][3]}</p></article><div className="portrait"><Canvas orthographic dpr={1}><Suspense fallback={null}><DetailProvider settings={settings} gallery><CultivatorStudio idle={false}><Studio version={version} focus={hero} side={side} direction={direction}/></CultivatorStudio></DetailProvider></Suspense></Canvas></div></section>}
    <section className="stage"><Canvas key={String(gallery)} orthographic={gallery} shadows="percentage" dpr={1} camera={{fov:48}} onPointerMissed={()=>useGameStore.getState().clearSelection()}>
      <Suspense fallback={null}><DetailProvider settings={settings} gallery={gallery}><CultivatorStudio idle={false}>{gallery?<Studio version={version} focus={null} side={side} direction={direction}/>:<Battlefield quality="standard" terrainInfo={false} debug={false} classic={false} reset={0} valleyMap renderFurniture={(entries,choose)=><Plinths entries={entries} choose={choose}/>} sprites={slots(version)} renderSprites={(entries,select)=><Actors entries={entries} select={select} version={version}/>}/>}</CultivatorStudio></DetailProvider><TrialMeter/></Suspense></Canvas>
      {!gallery&&(desk||handoff)&&<CommandPanel gallery={false}/>}</section>
    {gallery?<footer>{roles.map(r=><button key={r} aria-pressed={hero===r} onClick={()=>setFocus(r)}>{classes[r][1]}</button>)}</footer>:<footer>第 {match.roundNumber} 回合 · 紅 {match.pieces.filter(p=>p.alive&&p.faction==='red').length} ／ 黑 {match.pieces.filter(p=>p.alive&&p.faction==='black').length} {selected&&classes[match.pieces.find(p=>p.id===selected)!.type][1]}</footer>}</main></SkillHintContext.Provider>
}
