import { expect, it, vi } from 'vitest'
import { withTransaction } from './transaction.mjs'

function setup() {
  const client = { query: vi.fn(), release: vi.fn() }
  const pool = { connect: vi.fn().mockResolvedValue(client) }
  return { client, pool }
}

it.each([
  [false, 'begin'],
  [true, 'begin read only'],
])('runs work and commits on the same connection (readOnly=%s)', async (readOnly, begin) => {
  const { client, pool } = setup()
  const result = await withTransaction(pool, async connection => {
    expect(connection).toBe(client)
    expect(client.query.mock.calls).toEqual([[begin]])
    return 42
  }, { readOnly })

  expect(result).toBe(42)
  expect(client.query.mock.calls).toEqual([[begin], ['commit']])
  expect(client.release.mock.calls).toEqual([[false]])
})

it.each([false, true])('preserves the original error and discards only if rollback fails (%s)', async rollbackFails => {
  const { client, pool } = setup()
  const error = new Error('operation failed')
  client.query.mockImplementation(async sql => {
    if (sql === 'rollback' && rollbackFails) throw new Error('connection lost')
  })

  await expect(withTransaction(pool, () => { throw error })).rejects.toBe(error)
  expect(client.query.mock.calls).toEqual([['begin'], ['rollback']])
  expect(client.release.mock.calls).toEqual([[rollbackFails]])
})

it('does not return a result when commit fails', async () => {
  const { client, pool } = setup()
  const error = new Error('commit failed')
  client.query.mockResolvedValueOnce(undefined).mockRejectedValueOnce(error)

  await expect(withTransaction(pool, () => 42)).rejects.toBe(error)
  expect(client.query.mock.calls).toEqual([['begin'], ['commit'], ['rollback']])
  expect(client.release.mock.calls).toEqual([[false]])
})
