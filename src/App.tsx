import { Canvas } from '@react-three/fiber'
import { useState } from 'react'
import { OrbitControls } from '@react-three/drei'
import { PieceModel } from './game/PieceModel'
import { RenderSample } from './game/RenderSample'
import type { Faction, PieceType } from './game/pieces'
import {PaintedActors} from './game/cultivation/PaintedActors'
import {roles} from './game/cultivation/pieceBatch'
import { Battlefield } from './game/Battlefield'
import { factionNames, labels } from './game/pieces'
import { CommandPanel } from './game/commands/CommandPanel'
import { useGameStore } from './store/gameStore'

import {ObjectivePanel} from './game/terrain/ObjectivePanel'

import {MatchDesk} from './game/match/MatchDesk'

import {classes,unitName,type RulesMode} from './game/cultivation/classes'

import {SkillHintContext,type SkillDraft} from './game/cultivation/SkillHints'
import {presets,type Quality} from './game/realm/quality'
import {CultivatorStudio} from './game/cultivation/CultivatorStudio'
import {CultivationGallery} from './game/cultivation/Gallery'

import {DetailProvider} from './game/assets/DetailProvider'

export default function App({worldLink}:{worldLink?:React.ReactNode}={}) {
  const [terrainInfo,setTerrainInfo]=useState(true)
  const [debug,setDebug] = useState(false)
  const [reset,setReset] = useState(0)
  const [gallery,setGallery] = useState(false)
  const [draft,setDraft]=useState<SkillDraft>(null)
  const [quality,setQuality]=useState<Quality>(()=>{
    const params=new URLSearchParams(location.search)
    const requested=params.get('quality')
    return import.meta.env.DEV && params.has('profile') && (requested==='high' || requested==='low')?requested:'standard'
  })
  const [master,setMaster]=useState(true),[gate,setGate]=useState(true)
  const [rider,setRider]=useState(true)
  const [sword,setSword]=useState(true)
  const [wanderer,setWanderer]=useState(true)
  const [advisor,setAdvisor]=useState(true)
  const [idle,setIdle]=useState(true)
  const [lineup,setLineup]=useState(false)
  const [painted,setPainted]=useState(true)
  const [classic,setClassic] = useState(false)
  const [valleyMap,setValleyMap] = useState(true)
  const [type,setType] = useState<PieceType>('GENERAL')
  const [faction,setFaction] = useState<Faction>('red')
  const match=useGameStore(s=>s.match)
  const cultivation=match.rules==='CULTIVATION'
  const id = useGameStore(s => s.selectedUnitId)
  const piece = useGameStore(s=>s.match.pieces.find(p=>p.id===id))
  const handoff=useGameStore(s=>s.handoff)
  return <SkillHintContext.Provider value={{draft,setDraft}}><main className={cultivation?"app-shell cultivation"+(valleyMap && !gallery?" realm":""):"app-shell"}>
    <header className="hud" inert={handoff}>
      <div><h1>{gallery ? '兵種展示' : cultivation?'弈道：修仙戰場':'象棋戰場'}</h1><p className="subtitle">{cultivation?'Dao Battlefield':'Xiangqi Battlefield'}</p></div>
      <div className="tools">
        {worldLink}
        <label className="map-picker">對局規則 <select value={match.rules} disabled={match.phase==='RESOLVING'} onChange={e=>{
          const progressed=match.roundNumber>1 || match.orders.length>0 || match.phase!=='RED_PLANNING'
          if(!progressed || window.confirm('切換規則將清除目前對局並重新開局，確定？')) useGameStore.getState().restart(e.target.value as RulesMode)
        }}><option value="CLASSIC_WAR">象棋戰略</option><option value="CULTIVATION">修仙戰略</option></select></label>
        <MatchDesk key={match.phase==='GAME_OVER'?'ended':'playing'} match={match}/>
        <button onClick={() => setGallery(v => !v)}>{gallery ? '返回棋盤' : '兵種展示'}</button>
        {cultivation && <button aria-pressed={idle} onClick={()=>setIdle(v=>!v)}>待機靈氣 {idle?'開':'關'}</button>}
        {cultivation && <button aria-pressed={painted} onClick={()=>setPainted(v=>!v)}>{painted?'切換舊版 3D 修士':'切換新版八向修士'}</button>}
        {import.meta.env.DEV && cultivation && <details className="art-review"><summary>美術比較</summary>
          <label><input type="checkbox" checked={gate} onChange={e=>setGate(e.target.checked)}/>Blender 山門</label>
          <label><input type="checkbox" checked={master} onChange={e=>{setPainted(false);setMaster(e.target.checked)}}/>Blender 掌門</label>
          <label><input type="checkbox" checked={advisor} onChange={e=>{setPainted(false);setAdvisor(e.target.checked)}}/>Blender 陣法師</label>
          <label><input type="checkbox" checked={wanderer} onChange={e=>{setPainted(false);setWanderer(e.target.checked)}}/>Blender 散修</label>
          <label><input type="checkbox" checked={sword} onChange={e=>{setPainted(false);setSword(e.target.checked)}}/>Blender 劍修</label>
          <label><input type="checkbox" checked={rider} onChange={e=>{setPainted(false);setRider(e.target.checked)}}/>Blender 遁修</label>
          {quality==='low' && <small>棋盤使用遠距模型</small>}
        </details>}
        {gallery ? <>
          {cultivation && <button aria-pressed={lineup} onClick={()=>setLineup(v=>!v)}>{lineup?'單人檢視':'七職業並列'}</button>}
          <select disabled={cultivation && lineup} aria-label="兵種" value={type} onChange={e => setType(e.target.value as PieceType)}>
            {(Object.keys(labels) as PieceType[]).map(t => <option key={t} value={t}>{unitName(match.rules,t,faction)}</option>)}
          </select>
          {cultivation && !lineup && <span className="cultivation-art">{classes[type][2]} · {classes[type][3]}</span>}
          <button onClick={() => setFaction(v => v === 'red' ? 'black' : 'red')}>{factionNames[faction]} · 切換陣營</button>
        </> : <>
        {cultivation && valleyMap && <label className="map-picker">畫質 <select value={quality} onChange={e=>setQuality(e.target.value as Quality)}>{(Object.keys(presets) as Quality[]).map(k=><option key={k} value={k}>{presets[k].name}</option>)}</select></label>}
        <label className="map-picker">地圖 <select value={valleyMap ? 'valley' : 'classic'} onChange={e=>setValleyMap(e.target.value==='valley')}>
          <option value="valley">Battlefield</option><option value="classic">Classic Board</option>
        </select></label>
        <button aria-pressed={classic} onClick={() => setClassic(v => !v)}>{classic ? '使用立體兵種' : '使用傳統棋子'}</button>
        <div className="status" aria-live="polite">{piece
          ? `${factionNames[piece.faction]} · ${unitName(match.rules,piece.type,piece.faction)}（${piece.position.column}, ${piece.position.row}）`
          : '點擊棋子以選取'}</div>
        <button onClick={() => setReset(v => v+1)}>恢復鏡頭</button>
        <button aria-pressed={terrainInfo} onClick={()=>setTerrainInfo(v=>!v)}>地形提示 {terrainInfo?'開':'關'}</button>
        <button aria-pressed={debug} onClick={() => setDebug(v => !v)}>座標 {debug ? '開' : '關'}</button></>}
      </div>
    </header>
    {!gallery && !handoff && <ObjectivePanel inspect={terrainInfo}/>}
    <CommandPanel gallery={gallery}/>
    <section className="viewport" inert={handoff} aria-label="3D 象棋戰場">
      <Canvas key={gallery ? 'gallery' : 'board'} camera={{fov:48, position:[1.25,1,1.7]}} shadows="percentage" dpr={[1,2]} onPointerMissed={() => useGameStore.getState().clearSelection()}>
        {!(cultivation && valleyMap && !gallery) && <color attach="background" args={[valleyMap && !gallery ? '#333d39' : '#151713']}/>}
        <DetailProvider gallery={gallery} settings={{quality,gate,master,advisor,wanderer,sword,rider,legacy:import.meta.env.DEV && new URLSearchParams(location.search).get('assets')==='legacy'}}><CultivatorStudio idle={cultivation && idle}>
        {gallery && cultivation?<CultivationGallery painted={painted} idle={idle} type={type} faction={faction} lineup={lineup}/>:gallery ? <>
          <ambientLight intensity={1.5}/>
          <directionalLight position={[3,12,5]} intensity={2}/>
          <group rotation={[0, faction === 'red' ? Math.PI : 0, 0]}><PieceModel piece={{type,faction}}/></group>
          <OrbitControls makeDefault target={[0,.35,0]} enablePan={false} minDistance={1.1} maxDistance={4}/>
        </> : <Battlefield sprites={painted?roles:undefined} renderSprites={painted?(entries,select)=>roles.map(role=><PaintedActors key={role} role={role} entries={entries} select={select} selected={id??''} gallery={false} idle={idle}/>):undefined} quality={quality} terrainInfo={terrainInfo} debug={debug} reset={reset} classic={classic} valleyMap={valleyMap}/>}
        </CultivatorStudio></DetailProvider>
        {import.meta.env.DEV && !gallery && !classic && new URLSearchParams(location.search).has('profile') && <RenderSample/>}
      </Canvas>
      <div className="controls-hint">拖曳旋轉 · 滾輪縮放</div>
    </section>
  </main></SkillHintContext.Provider>
}
