// A transaction owns one pooled connection, including any SET LOCAL role or player identity.
export async function withTransaction(pool, work, { readOnly = false } = {}) {
  const client = await pool.connect()
  let discardConnection = false
  try {
    await client.query(readOnly ? 'begin read only' : 'begin')
    const result = await work(client)
    await client.query('commit')
    return result
  } catch (error) {
    try {
      await client.query('rollback')
    } catch {
      // Its transaction state is unknown. A later request must get a different connection.
      discardConnection = true
    }
    throw error
  } finally {
    client.release(discardConnection)
  }
}
