import { describe,expect,it } from 'vitest'
import { fromWorld,isValid,positions,toWorld } from './board'
import { initialPieces, type PieceType } from './pieces'
import { useGameStore } from '../store/gameStore'

describe('board geometry',() => {
  it('contains all 90 distinct, valid intersections',() => {
    expect(positions).toHaveLength(90)
    expect(new Set(positions.map(p => JSON.stringify(p))).size).toBe(90)
    expect(positions.every(isValid)).toBe(true)
    expect(isValid({column:1.5,row:3})).toBe(false)
  })
  it('centres the board around the river and round trips every point',() => {
    expect(toWorld({column:0,row:0})).toEqual([-4,0,-4.5])
    expect(toWorld({column:8,row:9})).toEqual([4,0,4.5])
    for(const p of positions) {
      const [x,,z] = toWorld(p)
      expect(fromWorld(x,z)).toEqual(p)
    }
    expect(fromWorld(4.6,0)).toBeNull()
    expect(fromWorld(0,-5.1)).toBeNull()
  })
})

it('deploys 32 distinct pieces without overlapping intersections',() => {
  expect(initialPieces).toHaveLength(32)
  expect(new Set(initialPieces.map(p => p.id)).size).toBe(32)
  expect(new Set(initialPieces.map(p => JSON.stringify(p.position))).size).toBe(32)
  expect(initialPieces.every(p => isValid(p.position))).toBe(true)
})
const types: Record<string,PieceType> = {R:'CHARIOT',H:'HORSE',E:'ELEPHANT',A:'ADVISOR',G:'GENERAL',C:'CANNON',S:'SOLDIER'}
it.each(['black','red'] as const)('matches the complete %s opening formation', faction => {
  const army = initialPieces.filter(p => p.faction === faction)
  expect(army).toHaveLength(16)
  const rows = ['RHEAGAEHR','.........','.C.....C.','S.S.S.S.S']
  rows.forEach((line,rank) => Array.from(line).forEach((symbol,column) => {
    const row = faction === 'black' ? rank : 9-rank
    expect(army.find(p => p.position.column === column && p.position.row === row)?.type).toBe(types[symbol])
  }))
})
it('switches the selection before clearing it',() => {
  const store = useGameStore.getState()
  for(const piece of initialPieces.slice(0,2)) {
    store.selectUnit(piece.id)
    expect(useGameStore.getState().selectedUnitId).toBe(piece.id)
  }
  store.clearSelection()
  expect(useGameStore.getState().selectedUnitId).toBeNull()
})
