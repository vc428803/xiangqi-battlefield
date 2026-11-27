import { Canvas } from '@react-three/fiber'
import { useState } from 'react'
import { Battlefield } from './game/Battlefield'
import { factionNames, initialPieces, labels } from './game/pieces'
import { useGameStore } from './store/gameStore'

export default function App() {
  const [debug,setDebug] = useState(false)
  const [reset,setReset] = useState(0)
  const id = useGameStore(s => s.selectedUnitId)
  const piece = initialPieces.find(p => p.id === id)
  return <main className="app-shell">
    <header className="hud">
      <div><h1>象棋戰場</h1><p className="subtitle">Xiangqi Battlefield</p></div>
      <div className="tools">
        <div className="status" aria-live="polite">{piece
          ? `${factionNames[piece.faction]} · ${labels[piece.type][piece.faction]}（${piece.position.column}, ${piece.position.row}）`
          : '點擊棋子以選取'}</div>
        <button onClick={() => setReset(v => v+1)}>恢復鏡頭</button>
        <button aria-pressed={debug} onClick={() => setDebug(v => !v)}>座標 {debug ? '開' : '關'}</button>
      </div>
    </header>
    <section className="viewport" aria-label="3D 象棋戰場">
      <Canvas camera={{fov:48}} shadows dpr={[1,2]} onPointerMissed={() => useGameStore.getState().clearSelection()}>
        <color attach="background" args={['#151713']}/>
        <Battlefield debug={debug} reset={reset}/>
      </Canvas>
      <div className="controls-hint">拖曳旋轉 · 滾輪縮放</div>
    </section>
  </main>
}
