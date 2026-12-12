import {describe, expect, it} from 'vitest'
import type {Faction, Piece, PieceType} from '../pieces'
import {chooseComputerMove} from './chessAi'
import {advanceChess, chessTargets, inCheck, legacyChessVersion, startChess, type ChessTurn} from './xiangqi'

const piece = (type: PieceType, faction: Faction, column: number, row: number): Piece =>
  ({id: faction + type + column, type, faction, position: {column, row}})
const red = piece('GENERAL', 'red', 4, 9)
const black = piece('GENERAL', 'black', 3, 0)

function position(side: Faction, ...pieces: Piece[]): ChessTurn {
  const turn = startChess(0)
  return {...turn, side, match: {...turn.match, pieces}}
}

function computerTurn(turn: ChessTurn) {
  const move = chooseComputerMove(turn)
  if (!move) throw new Error('Expected the computer to make a move')
  return advanceChess(turn, turn.side, move, turn.turnStartedAt)
}

describe('local capture-xiangqi opponent', () => {
  it('wins immediately with a legal flying general capture', () => {
    const target = piece('GENERAL', 'black', 4, 0)
    const turn = position('black', red, target)
    expect(chooseComputerMove(turn)).toEqual({kind: 'MOVE', pieceId: target.id, to: red.position})
    expect(computerTurn(turn).match.result).toEqual({winner: 'BLACK', criterion: 'general-captured'})
  })

  it('captures the opposing general with a cannon across exactly one piece', () => {
    const cannon = piece('CANNON', 'red', 1, 0)
    const screen = piece('ADVISOR', 'black', 2, 0)
    const next = computerTurn(position('red', red, black, cannon, screen))
    expect(next.lastMove).toMatchObject({id: cannon.id, capture: black.id})
    expect(next.match.pieces).toContain(screen)
    expect(next.match.result?.winner).toBe('RED')
  })

  it('escapes an immediate capture when a viable defense is available', () => {
    const rook = piece('CHARIOT', 'black', 4, 3)
    const soldier = piece('SOLDIER', 'red', 0, 6)
    const turn = position('red', red, black, rook, soldier)
    expect(inCheck(turn.match.pieces, 'red')).toBe(true)
    expect(chessTargets(turn.match.pieces, soldier, turn.match.ruleset_version)).toContainEqual({column: 0, row: 5})
    expect(inCheck(computerTurn(turn).match.pieces, 'red')).toBe(false)
  })

  it('finds a legal and deterministic opening for both sides', () => {
    const original = startChess(0)
    const snapshot = structuredClone(original)
    expect(chooseComputerMove(original)).toEqual(chooseComputerMove(original))
    const twoTurns = computerTurn(computerTurn(original))
    expect(original).toEqual(snapshot)
    expect(twoTurns).toMatchObject({actionSequence: 2, side: 'red'})
  })

  it('looks at the opponent reply before taking a defended piece', () => {
    const rook = piece('CHARIOT', 'black', 6, 4)
    const defended = piece('CHARIOT', 'red', 6, 6)
    const defender = piece('CHARIOT', 'red', 8, 6)
    const pawn = piece('SOLDIER', 'black', 2, 5)
    const free = piece('SOLDIER', 'red', 2, 6)
    const turn = position('black', red, black, rook, defended, defender, pawn, free)
    const greedy = advanceChess(turn, 'black', {kind: 'MOVE', pieceId: rook.id, to: defended.position}, 0)
    const reply = advanceChess(greedy, 'red', {kind: 'MOVE', pieceId: defender.id, to: defended.position}, 0)
    expect(reply.lastMove?.capture).toBe(rook.id)
    expect(computerTurn(turn).lastMove?.capture).not.toBe(defended.id)
  })

  it('does not play finished, unsupported, or immobile positions', () => {
    const opening = startChess(0)
    const result = advanceChess(opening, 'red', {kind: 'RESIGN'}, 0)
    expect(chooseComputerMove(result)).toBeNull()
    expect(chooseComputerMove(startChess(0, 180_000, legacyChessVersion))).toBeNull()
    expect(chooseComputerMove(position('red', black))).toBeNull()
  })
})
