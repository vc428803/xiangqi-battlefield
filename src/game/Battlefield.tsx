import { OrbitControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import { pieceSize, toWorld, width, depth } from './board'
import { initialPieces, type Piece } from './pieces'
import { PieceModel } from './PieceModel'
import { Surface } from './Surface'
import { useGameStore } from '../store/gameStore'

function Unit({piece, classic}: {piece: Piece; classic: boolean}) {
  const selected = useGameStore(s => s.selectedUnitId === piece.id)
  return <group position={toWorld(piece.position)} onClick={event => {
    event.stopPropagation()
    useGameStore.getState().selectUnit(piece.id)
  }}>
    <PieceModel piece={piece} classic={classic}/>
    {selected && <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.018,0]}>
      <ringGeometry args={[pieceSize.radius,pieceSize.ringRadius,48]}/>
      <meshBasicMaterial color="#ffdc63" toneMapped={false}/>
    </mesh>}
  </group>
}

function Camera({reset}: {reset: number}) {
  const {camera,size} = useThree()
  const distance = Math.max(depth*1.16,width*1.42*size.height/size.width)
  useLayoutEffect(() => {
    camera.position.set(0,distance*0.86,distance*0.52)
    camera.lookAt(0,0,0)
  },[camera,distance,reset])
  return <OrbitControls key={reset} makeDefault enableDamping={false} enablePan={false}
    minDistance={5} maxDistance={distance*2} maxPolarAngle={1.32}/>
}

export function Battlefield({debug,reset,classic}: {debug: boolean; reset: number; classic: boolean}) {
  return <>
    <ambientLight intensity={1.5}/>
    <directionalLight position={[3,12,5]} intensity={2} castShadow/>
    <group onClick={() => useGameStore.getState().clearSelection()}>
      <Surface debug={debug}/>
    </group>
    {initialPieces.map(piece => <Unit key={piece.id} piece={piece} classic={classic}/>)}
    <Camera reset={reset}/>
  </>
}
