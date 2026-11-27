import { expect, it } from 'vitest'
import { initialPieces } from './pieces'
import { pieceSize } from './board'
import { sculpt } from './sculpt'

it('builds coloured, finite miniature meshes within each intersection footprint', () => {
  for (const {type, faction} of initialPieces) {
    const mesh = sculpt(type, faction)
    const vertices = mesh.getAttribute('position')
    expect(vertices.count).toBeGreaterThan(0)
    expect(mesh.getAttribute('color').count).toBe(vertices.count)
    for (let i = 0; i < vertices.count; i++) {
      expect(Math.hypot(vertices.getX(i), vertices.getZ(i))).toBeLessThan(pieceSize.radius)
      expect(Number.isFinite(vertices.getY(i))).toBe(true)
    }
    mesh.dispose()
  }
})
