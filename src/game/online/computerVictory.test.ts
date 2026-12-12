import {expect, it, vi} from 'vitest'
import winningMoves from '../../../fixtures/computer-victory.json'
import type {ComputerMove} from './chessAi'
import {maxComputerVictoryMoves, verifyComputerVictory} from './computerVictory'

// A complete game played from the normal opening against the real black bot.
const victory: ComputerMove[] = winningMoves.map(move => ({...move, kind: 'MOVE'}))

it('accepts a complete red victory against the real black bot', async () => {
  await expect(verifyComputerVictory(victory)).resolves.toBe(true)
})

it('refuses an altered log containing an illegal red move', async () => {
  const changed: ComputerMove = {...victory[0]!, to: {column: 9, row: 7}}
  await expect(verifyComputerVictory([changed, ...victory.slice(1)])).resolves.toBe(false)
})

it('refuses a legal prefix without the final capture', async () => {
  await expect(verifyComputerVictory(victory.slice(0, -1))).resolves.toBe(false)
})

it('refuses extra moves after the final capture', async () => {
  await expect(verifyComputerVictory([...victory, victory[0]!])).resolves.toBe(false)
})

it('refuses empty and oversized logs', async () => {
  await expect(verifyComputerVictory([])).resolves.toBe(false)
  await expect(verifyComputerVictory(Array<ComputerMove>(maxComputerVictoryMoves + 1).fill(victory[0]!)))
    .resolves.toBe(false)
})

it('signals a transient failure when the replay exceeds its time budget', async () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValue(2_501)
  try {
    await expect(verifyComputerVictory(victory)).rejects.toThrow('Computer victory replay timed out')
  } finally {
    clock.mockRestore()
  }
})
