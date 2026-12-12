import { chooseComputerMove, type ComputerTurnRequest, type ComputerTurnResponse } from './chessAi'

self.addEventListener('message', ({data: {turn}}: MessageEvent<ComputerTurnRequest>) => {
  const response: ComputerTurnResponse = {
    actionSequence: turn.actionSequence,
    move: chooseComputerMove(turn),
  }
  self.postMessage(response)
})
