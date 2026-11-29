import {createHash} from 'node:crypto'
import {createReadStream, readFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

export async function fileSha256(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

// The expected identifier comes independently from the original cluster's pg_controldata.
// This check reads an existing archive; it does not connect to or alter either database.
export async function checkPeakBackup(directory, expectedSystemId) {
  if (!/^\d{1,20}$/.test(expectedSystemId ?? '')) throw Error('Expected PostgreSQL system identifier required')
  const proof = JSON.parse(readFileSync(join(directory, 'verified.json'), 'utf8'))
  if (proof.format !== 2 || proof.source?.systemIdentifier !== expectedSystemId ||
      proof.database !== 'dao_peak_test') {
    throw Error('Cannot verify this backup as coming from the specified game cluster')
  }
  if (!/^[a-f0-9]{64}$/.test(proof.dumpSha256) ||
      (await fileSha256(join(directory, 'game.dump'))) !== proof.dumpSha256) {
    throw Error('PostgreSQL archive SHA-256 mismatch')
  }
  return proof
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [directory, systemId] = process.argv.slice(2)
  if (!directory || !systemId) throw Error('Usage: check-peak-backup <backup-directory> <source-system-identifier>')
  const proof = await checkPeakBackup(directory, systemId)
  console.log('Source identifier and archive checksum match the restore record for', proof.tables.length, 'tables.')
}
