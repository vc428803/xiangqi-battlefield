import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import { Battlefield } from './game/Battlefield'
import { useGameStore } from './store/gameStore'

function App() {
  const selectedUnitId = useGameStore((state) => state.selectedUnitId)

  return (
    <main className="app-shell">
      <header className="hud">
        <div>
          <p className="eyebrow">PHASE 01 · 戰場原型</p>
          <h1>象棋戰場</h1>
          <p className="subtitle">Xiangqi Battlefield</p>
        </div>
        <div className="status" aria-live="polite">
          <span className="status-dot" />
          {selectedUnitId ? `已選取：${selectedUnitId}` : '等待調遣'}
        </div>
      </header>

      <section className="viewport" aria-label="3D 象棋戰場">
        <Canvas
          camera={{ position: [8, 10, 12], fov: 42 }}
          dpr={[1, 2]}
          gl={{ antialias: true }}
          shadows
        >
          <color attach="background" args={['#11100d']} />
          <fog attach="fog" args={['#11100d', 18, 34]} />
          <Suspense fallback={null}>
            <Battlefield />
          </Suspense>
        </Canvas>

        <div className="controls-hint" aria-hidden="true">
          拖曳旋轉 · 滾輪縮放 · 點擊選取
        </div>
      </section>

      <footer className="phase-note">
        <span>原型狀態</span>
        遊戲規則與戰鬥機制尚在設計中
      </footer>
    </main>
  )
}

export default App

