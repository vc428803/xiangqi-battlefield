import { useEffect, useMemo } from 'react'
import { pieceSize } from './board'
import { labels, type Piece } from './pieces'
import { makeTexture } from './texture'
import { ClassicPiece } from './ClassicPiece'
import { sculpt } from './sculpt'

import {Cultivator} from './cultivation/CultivatorStudio'
import type {RulesMode} from './cultivation/classes'

type Appearance = Pick<Piece, 'type' | 'faction'>

export function PieceModel({piece, classic = false,rules='CLASSIC_WAR',portrait=false,leading=false}: {piece: Appearance; classic?: boolean;rules?:RulesMode;portrait?:boolean;leading?:boolean}) {
  if(classic)return <ClassicPiece piece={piece}/>
  return rules==='CULTIVATION'?<Cultivator piece={piece} portrait={portrait} leading={leading}/>:<Miniature piece={piece}/>
}

function Miniature({piece}: {piece: Appearance}) {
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
  const geometry = useMemo(() => sculpt(piece.type, piece.faction), [piece.type, piece.faction])
  useEffect(() => () => geometry.dispose(), [geometry])
  const {radius} = pieceSize
  const baseHeight = 0.065
  return <group>
    <mesh position={[0,baseHeight/2,0]} castShadow>
      <cylinderGeometry args={[radius*0.95,radius,baseHeight,12]}/>
      <meshStandardMaterial color={ink}/>
    </mesh>
    <mesh geometry={geometry} position={[0,baseHeight,0]}
      rotation={[0, red ? Math.PI + 0.28 : 0.28, 0]} castShadow>
      <meshStandardMaterial vertexColors flatShading roughness={0.72}/>
    </mesh>
    <mesh position={[0,baseHeight+0.002,radius*0.70]} rotation={[-Math.PI/2,0,0]}>
      <circleGeometry args={[radius*0.22,20]}/>
      <meshStandardMaterial map={texture}/>
    </mesh>
  </group>
}
