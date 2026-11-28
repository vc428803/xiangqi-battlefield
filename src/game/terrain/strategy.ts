import { toWorld, type Position } from '../board'
import type { Piece } from '../pieces'

export const river = { north:4, south:5, middle:4.5, halfWidth:.265 } as const
export const bridges = [
  {id:'west', name:'西橋', column:1},
  {id:'east', name:'東橋', column:7},
] as const
export const bridgeWorldX = bridges.map(b=>toWorld({column:b.column,row:river.north})[0])
export function boundaryAt(column:number) {
  return bridges.some(b=>Math.abs(b.column-column)<=river.halfWidth) ? 'BRIDGE' : 'RIVER'
}
export const terrainStats = {
  PLAIN:{name:'平地',attack:0,defense:0,color:'#acac78'},
  ROAD:{name:'道路',attack:0,defense:0,color:'#b89a6e'},
  FOREST:{name:'森林',attack:0,defense:10,color:'#45855e'},
  HIGHLAND:{name:'高地',attack:10,defense:5,color:'#d09653'},
  FORTRESS:{name:'城池',attack:0,defense:15,color:'#808fac'},
} as const
export function terrainAt({column,row}:Position):keyof typeof terrainStats {
  const rank=Math.min(row,9-row)
  if(rank===0 && column>=3 && column<=5) return 'FORTRESS'
  if(rank===3 && (column===0 || column===8)) return 'FOREST'
  if(rank===2 && (column===2 || column===6)) return 'HIGHLAND'
  if(bridges.some(b=>b.column===column)) return 'ROAD'
  return 'PLAIN'
}
export const bonusAt=(p:Position)=>terrainStats[terrainAt(p)]
export function passageAllowed(piece:Piece,to:Position) {
  const from=piece.position
  if((from.row<river.middle)===(to.row<river.middle)) return true
  const leg={column:from.column+Math.trunc((to.column-from.column)/2),
    row:from.row+Math.trunc((to.row-from.row)/2)}
  const path=piece.type==='HORSE'?[from,leg,to]:[from,to]
  return path.slice(1).every((b,i)=>{
    const a=path[i]!
    if((a.row<river.middle)===(b.row<river.middle)) return true
    const crossing=a.column+(b.column-a.column)*(river.middle-a.row)/(b.row-a.row)
    return boundaryAt(crossing)==='BRIDGE'
  })
}
export const riverMessage='渡河必須通過西橋（欄 1）或東橋（欄 7），馬依馬腿路徑判定。'
