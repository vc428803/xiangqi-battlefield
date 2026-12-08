import {useLayoutEffect,useMemo,useRef} from 'react'
import {useFrame,useLoader} from '@react-three/fiber'
import {LinearFilter,SRGBColorSpace,TextureLoader} from 'three'
import type {Faction,PieceType} from '../../game/pieces'
import generalRed from './art/practice-general-turntable.webp'
import generalBlack from './art/practice-general-turntable-black.webp'
import advisorRed from './art/practice-advisor-turntable.webp'
import advisorBlack from './art/practice-advisor-turntable-black.webp'
import elephantRed from './art/practice-elephant-turntable.webp'
import elephantBlack from './art/practice-elephant-turntable-black.webp'
import chariotRed from './art/practice-chariot-turntable.webp'
import chariotBlack from './art/practice-chariot-turntable-black.webp'
import horseRed from './art/practice-horse-turntable.webp'
import horseBlack from './art/practice-horse-turntable-black.webp'
import cannonRed from './art/practice-spell-turntable.webp'
import cannonBlack from './art/practice-spell-turntable-black.webp'
import soldierRed from './art/practice-soldier-turntable.webp'
import soldierBlack from './art/practice-soldier-turntable-black.webp'

const portraits:Record<PieceType,Record<Faction,string>>={
 GENERAL:{red:generalRed,black:generalBlack},
 ADVISOR:{red:advisorRed,black:advisorBlack},
 ELEPHANT:{red:elephantRed,black:elephantBlack},
 CHARIOT:{red:chariotRed,black:chariotBlack},
 HORSE:{red:horseRed,black:horseBlack},
 CANNON:{red:cannonRed,black:cannonBlack},
 SOLDIER:{red:soldierRed,black:soldierBlack},
}

const columns=4,rows=2
const frameAngle=2*Math.PI/(columns*rows)
const height=1.18

export function PracticePortrait({type,faction}:{type:PieceType;faction:Faction}){
 const source=useLoader(TextureLoader,portraits[type][faction])
 const previousFrame=useRef(-1)
 const map=useMemo(()=>{
  const texture=source.clone()
  texture.colorSpace=SRGBColorSpace
  // No mipmaps so downsampling cannot blend the rows of the turntable atlas.
  texture.generateMipmaps=false
  texture.minFilter=LinearFilter
  texture.repeat.set(1/columns,1/rows)
  return texture
 },[source])
 useLayoutEffect(()=>{
  previousFrame.current=-1
  return ()=>map.dispose()
 },[map])
 useFrame(({camera})=>{
  const angle=Math.atan2(camera.position.x,camera.position.z)
  const count=columns*rows
  const frame=(Math.round(angle/frameAngle)+count)%count
  if(frame===previousFrame.current)return
  previousFrame.current=frame
  map.offset.set((frame%columns)/columns,(rows-1-Math.floor(frame/columns))/rows)
 })
 return <>
  <mesh rotation-x={-Math.PI/2} renderOrder={-1}>
   <planeGeometry args={[.57,.42]}/>
   <shaderMaterial transparent depthWrite={false}
    vertexShader={`varying vec2 surface;
      void main() {
        surface = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`}
    fragmentShader={`varying vec2 surface;
      void main() {
        float opacity = 0.56 * (1.0 - smoothstep(0.03, 0.50, length(surface - vec2(0.5))));
        gl_FragColor = vec4(0.085, 0.069, 0.064, opacity);
      }`}/>
  </mesh>
  <sprite position-y={height/2} scale={[height*352/492,height,1]}>
   <spriteMaterial map={map} transparent alphaTest={.035} depthWrite={false} toneMapped={false}/>
  </sprite>
 </>
}
