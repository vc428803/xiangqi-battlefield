// @vitest-environment node
import {afterEach, expect, it, vi} from 'vitest'
import {mkdtempDisposableSync} from 'node:fs'
import {createServer, get} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import config from '../vite.config.ts'
import * as auth from './auth.mjs'
import {arenaPlugin} from './plugin.mjs'
import {gameSession} from './local-game-config.mjs'

vi.mock('./local-game-config.mjs', () => ({gameSession: vi.fn()}))
vi.mock('vite', async importOriginal => ({
 ...await importOriginal(),
 loadEnv: () => ({
  DAO_LOCAL_PEAK_ACCEPTANCE: process.env.DAO_LOCAL_PEAK_ACCEPTANCE,
  DAO_LOCAL_PEAK_RECORDS: process.env.DAO_LOCAL_PEAK_RECORDS,
 }),
}))

afterEach(() => vi.unstubAllEnvs())

it.each([
 {label: 'ordinary development'},
 {label: 'explicit development acceptance', acceptance: true, enabled: true},
 {label: 'development acceptance without a selected database', selected: false, acceptance: true},
 {label: 'retired records flag', selected: false, records: true},
 {label: 'retired records mode', selected: false, mode: 'peak-records'},
 {label: 'acceptance without a selected database', selected: false, mode: 'peak-acceptance'},
 {label: 'unified acceptance', mode: 'peak-acceptance', enabled: true},
 {label: 'preview', mode: 'peak-acceptance', isPreview: true},
 {label: 'build', mode: 'peak-acceptance', command: 'build'},
])('keeps HTTP and WebSocket requests on the game host in $label',
 ({command = 'serve', mode = 'development', isPreview = false, selected = true, acceptance = false, records = false, enabled = false}) => {
  vi.mocked(gameSession).mockReturnValue(selected ? 'session-fixture' : null)
  vi.stubEnv('DAO_LOCAL_PEAK_ACCEPTANCE', acceptance ? '1' : '0')
  vi.stubEnv('DAO_LOCAL_PEAK_RECORDS', records ? '1' : '0')
  const settings = config({command, mode, isPreview})
  expect(settings.server.proxy ?? {}).toEqual({})
  expect(settings.preview.proxy ?? {}).toEqual({})
  expect(settings.define['import.meta.env.VITE_PEAK_REGISTRATION']).toBe(JSON.stringify(enabled ? 'enabled' : 'closed'))
 })

it('serves legacy private history locally and returns JSON 503 for unavailable peak history', async () => {
 const directory = mkdtempDisposableSync(join(tmpdir(), 'dao-records-test-'))
 const middleware = []
 const server = createServer((req, res) => {
  let index = 0
  const next = () => middleware[index++](req, res, next)
  next()
 })
 const outbound = vi.fn(() => { throw Error('Unexpected outbound request') })
 vi.stubGlobal('fetch', outbound)
 vi.spyOn(auth, 'arenaAuthenticator').mockReturnValue(async token => token === 'offline-fixture' ? {id: 'fixture-player'} : null)
 vi.mocked(gameSession).mockReturnValue(null)
 try {
  const cwd = vi.spyOn(process, 'cwd').mockReturnValue(directory.path)
  try {
   await arenaPlugin().configureServer({
    config: {server: {host: '127.0.0.1'}}, httpServer: server,
    middlewares: {use: handler => middleware.push(handler)},
   })
  } finally { cwd.mockRestore() }
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
  function history(mode, headers = {}) {
   return new Promise((ok, fail) => {
    get({hostname: '127.0.0.1', port: server.address().port, path: '/pvp/records?mode=' + mode, headers}, res => {
     let body = ''
     res.setEncoding('utf8').on('data', chunk => {body += chunk})
     res.on('end', () => ok({status: res.statusCode, type: res.headers['content-type'], body}))
    }).on('error', fail)
   })
  }
  const headers = {authorization: 'Bearer offline-fixture'}
  expect((await history('peak')).status).toBe(401)
  expect(await history('peak', headers)).toMatchObject({status: 503, type: 'application/json', body: '{}'})
  const personal = await history('private', headers)
  expect(personal.status).toBe(200)
  expect(JSON.parse(personal.body).summary.count).toBe(0)
  expect(outbound).not.toHaveBeenCalled()
 } finally {
  await new Promise(done => server.close(done))
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  directory.remove()
 }
})
