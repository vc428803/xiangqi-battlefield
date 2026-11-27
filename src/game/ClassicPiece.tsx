import { useEffect, useMemo } from 'react'
import { pieceSize } from './board'
import { labels, type Piece } from './pieces'
import { makeTexture } from './texture'

export function ClassicPiece({piece}: {piece: Pick<Piece, 'type' | 'faction'>}) {
  const red = piece.faction === 'red'
  const ink = red ? '#8d2f25' : '#202523'
  const cap = red ? '#efb86b' : '#b7c0a8'
  const label = labels[piece.type][piece.faction]
  const texture = useMemo(() => makeTexture(256,256,ctx => {
    ctx.fillStyle = cap
    ctx.fillRect(0,0,256,256)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = ink
    ctx.font = 'bold 180px serif'
    ctx.fillText(label,128,134)
  }),[cap,ink,label])
  useEffect(() => () => texture.dispose(),[texture])
  const {radius,height,capHeight} = pieceSize
  return <group>
    <mesh position={[0,height/2,0]} castShadow>
      <cylinderGeometry args={[radius*0.92,radius,height,40]}/>
      <meshStandardMaterial color={ink}/>
    </mesh>
    <mesh position={[0,height+capHeight/2,0]} castShadow>
      <cylinderGeometry args={[radius*0.85,radius*0.92,capHeight,40]}/>
      <meshStandardMaterial color={cap}/>
    </mesh>
    <mesh position={[0,height+capHeight+0.001,0]} rotation={[-Math.PI/2,0,0]}>
      <circleGeometry args={[radius*0.85,40]}/>
      <meshStandardMaterial map={texture}/>
    </mesh>
  </group>
}
