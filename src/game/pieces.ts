import type { Position } from './board'

export type Faction = 'red' | 'black'
export const factionNames = { red: '紅方', black: '黑方' }
export const labels = {
  GENERAL: {red: '帥', black: '將'}, ADVISOR: {red: '仕', black: '士'},
  ELEPHANT: {red: '相', black: '象'}, CHARIOT: {red: '車', black: '車'},
  HORSE: {red: '馬', black: '馬'}, CANNON: {red: '炮', black: '砲'},
  SOLDIER: {red: '兵', black: '卒'},
} as const
export type PieceType = keyof typeof labels
export interface Piece {
  readonly id: string
  readonly type: PieceType
  readonly faction: Faction
  readonly position: Position
}

function deployment(faction: Faction): Piece[] {
  const pieces: Piece[] = []
  function place(type: PieceType, column: number, rank: number) {
    pieces.push({id: [faction, type, column].join('-'), type, faction,
      position: {column, row: faction === 'red' ? 9 - rank : rank}})
  }
  const back: PieceType[] = ['CHARIOT','HORSE','ELEPHANT','ADVISOR','GENERAL','ADVISOR','ELEPHANT','HORSE','CHARIOT']
  back.forEach((type, column) => place(type, column, 0))
  for (const column of [1,7]) place('CANNON', column, 2)
  for (const column of [0,2,4,6,8]) place('SOLDIER', column, 3)
  return pieces
}
export const initialPieces: readonly Piece[] = [...deployment('black'), ...deployment('red')]
