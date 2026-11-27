import type { Piece,PieceType } from '../pieces'

export const stats = {
  GENERAL:{hp:150,attack:30,defense:25}, ADVISOR:{hp:120,attack:20,defense:30},
  ELEPHANT:{hp:180,attack:35,defense:35}, CHARIOT:{hp:140,attack:45,defense:20},
  HORSE:{hp:100,attack:40,defense:15}, CANNON:{hp:80,attack:50,defense:10},
  SOLDIER:{hp:80,attack:25,defense:10},
} satisfies Record<PieceType,{hp:number;attack:number;defense:number}>
export interface Unit extends Piece { hp:number; alive:boolean }
export const maxHP=(p:Piece)=>stats[p.type].hp
export const enlist=(p:Piece):Unit=>({...p,hp:maxHP(p),alive:true})
export const damage=(a:Piece,d:Piece)=>Math.max(5,stats[a.type].attack-stats[d.type].defense)
