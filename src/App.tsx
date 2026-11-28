import { Canvas } from '@react-three/fiber'
import { useState } from 'react'
import { OrbitControls } from '@react-three/drei'
import { PieceModel } from './game/PieceModel'
import { RenderSample } from './game/RenderSample'
import type { Faction, PieceType } from './game/pieces'
import { Battlefield } from './game/Battlefield'
import { factionNames, labels } from './game/pieces'
import { CommandPanel } from './game/commands/CommandPanel'
import { useGameStore } from './store/gameStore'

import {ObjectivePanel} from './game/terrain/ObjectivePanel'

import {MatchDesk} from './game/match/MatchDesk'

export default function App() {
  const [terrainInfo,setTerrainInfo]=useState(true)
  const [debug,setDebug] = useState(false)
  const [reset,setReset] = useState(0)
  const [gallery,setGallery] = useState(false)
  const [classic,setClassic] = useState(false)
  const [valleyMap,setValleyMap] = useState(true)
  const [type,setType] = useState<PieceType>('GENERAL')
  const [faction,setFaction] = useState<Faction>('red')
  const match=useGameStore(s=>s.match)
  const id = useGameStore(s => s.selectedUnitId)
  const piece = useGameStore(s=>s.match.pieces.find(p=>p.id===id))
  const handoff=useGameStore(s=>s.handoff)
  return <main className="app-shell">
    <header className="hud" inert={handoff}>
      <div><h1>{gallery ? '兵種展示' : '象棋戰場'}</h1><p className="subtitle">Xiangqi Battlefield</p></div>
      <div className="tools">
        <MatchDesk key={match.phase==='GAME_OVER'?'ended':'playing'} match={match}/>
        <button onClick={() => setGallery(v => !v)}>{gallery ? '返回棋盤' : '兵種展示'}</button>
        {gallery ? <>
          <select aria-label="兵種" value={type} onChange={e => setType(e.target.value as PieceType)}>
            {(Object.keys(labels) as PieceType[]).map(t => <option key={t} value={t}>{labels[t][faction]}</option>)}
          </select>
          <button onClick={() => setFaction(v => v === 'red' ? 'black' : 'red')}>{factionNames[faction]} · 切換陣營</button>
        </> : <>
        <label className="map-picker">地圖 <select value={valleyMap ? 'valley' : 'classic'} onChange={e=>setValleyMap(e.target.value==='valley')}>
          <option value="valley">Battlefield</option><option value="classic">Classic Board</option>
        </select></label>
        <button aria-pressed={classic} onClick={() => setClassic(v => !v)}>{classic ? '使用立體兵種' : '使用傳統棋子'}</button>
        <div className="status" aria-live="polite">{piece
          ? `${factionNames[piece.faction]} · ${labels[piece.type][piece.faction]}（${piece.position.column}, ${piece.position.row}）`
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
        <color attach="background" args={[valleyMap && !gallery ? '#333d39' : '#151713']}/>
        {gallery ? <>
          <ambientLight intensity={1.5}/>
          <directionalLight position={[3,12,5]} intensity={2}/>
          <group rotation={[0, faction === 'red' ? Math.PI : 0, 0]}><PieceModel piece={{type,faction}}/></group>
          <OrbitControls makeDefault target={[0,.35,0]} enablePan={false} minDistance={1.1} maxDistance={4}/>
        </> : <Battlefield terrainInfo={terrainInfo} debug={debug} reset={reset} classic={classic} valleyMap={valleyMap}/>}
        {import.meta.env.DEV && !gallery && !classic && location.search === '?profile' && <RenderSample/>}
      </Canvas>
      <div className="controls-hint">拖曳旋轉 · 滾輪縮放</div>
    </section>
  </main>
}
