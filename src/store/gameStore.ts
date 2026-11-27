import { create } from 'zustand'

interface GameState {
  selectedUnitId: string | null
  selectUnit: (unitId: string) => void
  clearSelection: () => void
}

export const useGameStore = create<GameState>((set) => ({
  selectedUnitId: null,
  selectUnit: (unitId) => set({ selectedUnitId: unitId }),
  clearSelection: () => set({ selectedUnitId: null }),
}))

