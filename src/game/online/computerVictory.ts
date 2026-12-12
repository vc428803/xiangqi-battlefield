import {chooseComputerMove, type ComputerMove} from './chessAi'
import {advanceChess, startChess} from './xiangqi'

export const maxComputerVictoryMoves = 256
const verifyBudgetMs = 2_500

export async function verifyComputerVictory(moves: readonly ComputerMove[]): Promise<boolean> {
  if (!moves.length || moves.length > maxComputerVictoryMoves) return false

  const deadline = performance.now() + verifyBudgetMs
  let turn = startChess(0)
  for (const [index, move] of moves.entries()) {
    // Exhausted compute time is retryable, even when the proof is valid.
    if (performance.now() >= deadline) throw new Error('Computer victory replay timed out')
    try {
      if (turn.side !== 'red' || move.kind !== 'MOVE') return false
      turn = advanceChess(turn, 'red', move, turn.turnStartedAt)
      const result = turn.match.result
      if (result) {
        return index === moves.length - 1 && result.winner === 'RED' && result.criterion === 'general-captured'
      }
      if (index === moves.length - 1) return false

      const reply = chooseComputerMove(turn)
      turn = advanceChess(turn, 'black', reply ?? {kind: 'RESIGN'}, turn.turnStartedAt)
      if (turn.match.result) return false
    } catch {
      return false
    }

    // Let other requests run between turns while replaying a long game.
    await new Promise<void>(resolve => setTimeout(resolve, 0))
  }
  return false
}
