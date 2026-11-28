import {createContext} from 'react'
import type {Object3D} from 'three'
import type {Piece} from '../pieces'
import {labels} from '../pieces'

export const roles=Object.keys(labels) as Piece['type'][]
export const plaqueCell=(p:Pick<Piece,'type'|'faction'>)=>roles.indexOf(p.type)+(p.faction==='black'?7:0)
export type Anchor={piece:Piece;body:Object3D;health:number}
export function registry(){
  const anchors=new Map<string,Anchor>()
  const visible={red:[] as string[],black:[] as string[]}
  return {anchors,visible,register(a:Anchor){
    anchors.set(a.piece.id,a)
    return ()=>{if(anchors.get(a.piece.id)===a)anchors.delete(a.piece.id)}
  },pick(side:Piece['faction'],slot:number|undefined){
    const id=slot===undefined?undefined:visible[side][slot]
    return id && anchors.has(id)?id:undefined
  }}
}
export const PieceBatch=createContext<ReturnType<typeof registry>|null>(null)
