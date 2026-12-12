import type { Position } from '../board'
import type { Faction, Piece, PieceType } from '../pieces'
import { advanceChess, chessTargets, chessVersion, inCheck, type ChessTurn } from './xiangqi'

export interface ComputerMove {
  kind: 'MOVE'
  pieceId: string
  to: Position
}

export interface ComputerTurnRequest {
  turn: ChessTurn
}

export interface ComputerTurnResponse {
  actionSequence: number
  move: ComputerMove | null
}

const material: Record<PieceType, number> = {
  GENERAL: 0, ADVISOR: 225, ELEPHANT: 225, HORSE: 435, CHARIOT: 900, CANNON: 450, SOLDIER: 100,
}
const win = 100_000
const replyLineLimit = 10
const other = (side: Faction): Faction => side === 'red' ? 'black' : 'red'

function pieceValue({faction, position, type}: Piece) {
  const advance = faction === 'red' ? 9 - position.row : position.row
  const center = 4 - Math.abs(position.column - 4)
  if (type === 'SOLDIER') return material[type] + advance * 4 + (advance > 4 ? 18 + center * 2 : 0)
  if (type === 'HORSE' || type === 'CANNON' || type === 'CHARIOT') {
    return material[type] + Math.min(advance, 6) * 3 + center * 3
  }
  return material[type]
}

function score(turn: ChessTurn, player: Faction) {
  const result = turn.match.result
  if (result?.winner === 'DRAW') return 0
  if (result) return result.winner.toLowerCase() === player ? win : -win

  const threatened = other(turn.side)
  // In capture-v1, an attacked opposing general can be captured immediately.
  if (inCheck(turn.match.pieces, threatened)) return turn.side === player ? win - 1 : 1 - win

  return turn.match.pieces.reduce((value, piece) =>
    value + pieceValue(piece) * (piece.faction === player ? 1 : -1), 0)
}

function moves(turn: ChessTurn): ComputerMove[] {
  const {pieces, ruleset_version: rules} = turn.match
  return pieces.filter(piece => piece.faction === turn.side).flatMap(piece =>
    chessTargets(pieces, piece, rules).map(to => ({kind: 'MOVE', pieceId: piece.id, to})))
}

function apply(turn: ChessTurn, move: ComputerMove) {
  // Local search models legal turns without advancing the live game clock.
  return advanceChess(turn, turn.side, move, turn.turnStartedAt)
}

export function chooseComputerMove(turn: ChessTurn): ComputerMove | null {
  if (turn.match.ruleset_version !== chessVersion || turn.match.result || turn.timeoutLoser) return null

  const player = turn.side
  const candidates = moves(turn).map(move => {
    const next = apply(turn, move)
    return {move, next, immediate: score(next, player)}
  }).sort((a, b) => b.immediate - a.immediate)
  const first = candidates[0]
  if (!first) return null
  if (first.immediate === win) return first.move

  let bestMove = first.move
  let bestScore = -Infinity
  for (const {move, next, immediate} of candidates.slice(0, replyLineLimit)) {
    let replyScore = immediate
    if (!next.match.result && immediate > 1 - win) {
      const responses = moves(next)
      if (responses.length) {
        replyScore = Infinity
        for (const response of responses) {
          replyScore = Math.min(replyScore, score(apply(next, response), player))
          // An opponent can force this score already, so further replies cannot improve it.
          if (replyScore <= bestScore) break
        }
      }
    }
    if (replyScore > bestScore) {
      bestMove = move
      bestScore = replyScore
    }
  }
  return bestMove
}
