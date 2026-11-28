import { initialPieces } from '../pieces'

export const matchConfig = {
  startingUnits: initialPieces.filter(p => p.faction === 'red').length,
  ordersPerSide: 3,
  scoreTarget: 15,
  roundLimit: 30,
  bridgePoints: 1,
} as const
