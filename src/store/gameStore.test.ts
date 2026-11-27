import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from './gameStore'

describe('gameStore', () => {
  beforeEach(() => {
    useGameStore.setState({ selectedUnitId: null })
  })

  it('selects a unit', () => {
    useGameStore.getState().selectUnit('red-general')

    expect(useGameStore.getState().selectedUnitId).toBe('red-general')
  })

  it('clears the current selection', () => {
    useGameStore.getState().selectUnit('black-general')
    useGameStore.getState().clearSelection()

    expect(useGameStore.getState().selectedUnitId).toBeNull()
  })
})

