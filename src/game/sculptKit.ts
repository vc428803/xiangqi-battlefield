import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute,
  Matrix4, Quaternion, SphereGeometry, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Faction } from './pieces'

type Triple = [number, number, number]
const gold = '#d1a959'
const iron = '#495059'
const wood = '#70503a'
const ivory = '#f2dfb0'

// Sculpt in local coordinates with the front facing +Z. Bake each miniature
// into a single vertex-coloured mesh so detail does not multiply draw calls.
export function createSculptKit(faction: Faction, ovalSegments: [number,number] = [8,6]) {
  const lacquer = faction === 'red' ? '#a63228' : '#263840'
  const trim = faction === 'red' ? gold : '#a8bcb5'
  const parts: BufferGeometry[] = []

  function place(shape: BufferGeometry, color: string, at: Triple, scale: Triple, tilt: Triple) {
    shape.applyMatrix4(new Matrix4().compose(new Vector3(...at),
      new Quaternion().setFromEuler(new Euler(...tilt)), new Vector3(...scale)))
    const tint = new Color(color)
    const colors = new Float32Array(shape.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    shape.setAttribute('color', new Float32BufferAttribute(colors, 3))
    parts.push(shape)
  }

  function box(color: string, at: Triple, size: Triple, tilt: Triple = [0,0,0]) {
    place(new BoxGeometry(), color, at, size, tilt)
  }
  function oval(color: string, at: Triple, radii: Triple, tilt: Triple = [0,0,0]) {
    place(new SphereGeometry(1, ...ovalSegments), color, at, radii, tilt)
  }
  function taper(color: string, at: Triple, top: number, bottom: number, height: number,
    sides = 8, tilt: Triple = [0,0,0]) {
    place(new CylinderGeometry(top,bottom,height,sides), color, at, [1,1,1], tilt)
  }
  function helmet(x: number, y: number, z: number) {
    oval(ivory,[x,y,z],[.079,.091,.076])
    taper(lacquer,[x,y+.067,z],.046,.11,.084)
  }
  function wheels(z: number, radius: number) {
    for (const x of [-.205,.205]) {
      taper(wood,[x,radius,z],radius,radius,.065,12,[0,0,Math.PI/2])
      taper(trim,[x*1.15,radius,z],radius*.38,radius*.38,.032,8,[0,0,Math.PI/2])
    }
  }
  function flag(x: number, y: number, z: number) {
    taper(wood,[x,y/2,z],.014,.018,y)
    box(lacquer,[x+.09,y-.091,z],[.18,.16,.024])
    box(trim,[x+.09,y-.15,z],[.18,.023,.026])
  }
  function legs(color: string, spread: number, length: number) {
    for(const x of [-spread,spread]) for(const z of [-length,length])
      box(color,[x,.12,z],[.082,.24,.09])
  }

  function finish() {
    const mesh = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    return mesh
  }
  return { place, lacquer, trim, wood, ivory, iron, legs, wheels, flag, box, oval, taper, helmet, finish }
}
