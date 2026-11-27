export interface Position { readonly column: number; readonly row: number }

export const board = { columns: 9, rows: 10, spacing: 1, margin: 0.65, thickness: 0.4 } as const
export const pieceSize = { radius: 0.40, height: 0.28, capHeight: 0.06, ringRadius: 0.48 }
export const width = (board.columns - 1) * board.spacing + 2 * board.margin
export const depth = (board.rows - 1) * board.spacing + 2 * board.margin
export const positions = Array.from({ length: board.rows * board.columns }, (_, i) => ({
  column: i % board.columns, row: Math.floor(i / board.columns),
}))

export function isValid({column, row}: Position) {
  return Number.isInteger(column) && Number.isInteger(row) &&
    column >= 0 && column < board.columns && row >= 0 && row < board.rows
}

// The board surface is y = 0. Increasing row points toward red (+z).
export function toWorld({column, row}: Position): [number, number, number] {
  return [(column - (board.columns - 1)/2) * board.spacing, 0, (row - (board.rows - 1)/2) * board.spacing]
}

export function fromWorld(x: number, z: number): Position | null {
  const column = Math.round(x / board.spacing + (board.columns - 1)/2)
  const row = Math.round(z / board.spacing + (board.rows - 1)/2)
  return isValid({column, row}) ? {column: column || 0, row: row || 0} : null
}
