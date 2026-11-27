import { OrbitControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import { pieceSize, toWorld, width, depth } from './board'
import { initialPieces, type Piece } from './pieces'
import { PieceModel } from './PieceModel'
import { Surface } from './Surface'
import { Terrain } from './terrain/Terrain'
import { valley } from './terrain/map'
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

function Camera({reset,valleyMap}: {reset: number; valleyMap:boolean}) {
  const {camera,size} = useThree()
  const distance = valleyMap ? Math.max(valley.depth*1.46,valley.width*1.43*size.height/size.width)
    : Math.max(depth*1.16,width*1.42*size.height/size.width)
  useLayoutEffect(() => {
    camera.position.set(0,distance*0.86,distance*0.52)
    camera.lookAt(0,0,0)
  },[camera,distance,reset])
  return <OrbitControls key={reset} makeDefault enableDamping={false} enablePan={false}
    minDistance={5} maxDistance={distance*2} maxPolarAngle={1.32}/>
}

export function Battlefield({debug,reset,classic,valleyMap}: {debug: boolean; reset: number; classic: boolean; valleyMap:boolean}) {
  return <>
    {valleyMap && <fog attach="fog" args={['#333d39',52,98]}/>}
    <hemisphereLight args={['#fff2db','#9baf93',1.45]}/>
    <directionalLight position={[-5,11,4]} color="#fff0d4" intensity={2} castShadow
      shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={10} shadow-camera-bottom={-10}
      shadow-mapSize={[1024,1024]} shadow-normalBias={.018}/>
    <group onClick={() => useGameStore.getState().clearSelection()}>
      {valleyMap ? <Terrain debug={debug}/> : <Surface debug={debug}/>}
    </group>
    {initialPieces.map(piece => <Unit key={piece.id} piece={piece} classic={classic}/>)}
    <Camera reset={reset} valleyMap={valleyMap}/>
  </>
}
