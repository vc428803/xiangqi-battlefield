// @vitest-environment node
import {afterEach, expect, it, vi} from 'vitest'
import {mkdtempDisposableSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import config from '../vite.config.ts'
import * as database from './game-db.mjs'
import {arenaPlugin} from './plugin.mjs'
import {gameSession} from './local-game-config.mjs'

vi.mock('./local-game-config.mjs', async importOriginal => ({...await importOriginal(),gameSession:vi.fn()}))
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

it.each([
 {command:'serve',selected:true,isPreview:false,expected:'enabled'},
 {command:'serve',selected:false,isPreview:false,expected:'closed'},
 {command:'serve',selected:true,isPreview:true,expected:'closed'},
 {command:'build',selected:true,isPreview:false,expected:'closed'},
])('restricts the combined features to the prepared lab ($command, $selected, $isPreview)',
 ({command,selected,isPreview,expected})=>{
  vi.mocked(gameSession).mockReturnValue(selected?'session-fixture':null)
  const settings=config({command,mode:'world-market-acceptance',isPreview})
  for(const feature of ['PEAK_REGISTRATION','WORLD_INCARNATION','MARKET_AUCTION']){
   expect(settings.define['import.meta.env.VITE_'+feature]).toBe(JSON.stringify(expected))
  }
  if(command==='serve'&&!isPreview)expect(vi.mocked(gameSession).mock.lastCall[0]).toMatch(/[\\/]world-market-acceptance[\\/]active\.json$/)
 })

it.each(['missing','malformed','database unavailable'])('keeps SQLite sealed when the unified host cannot start: %s',async failure=>{
 const directory=mkdtempDisposableSync(join(tmpdir(),'dao-cutover-'))
 const {gameSession:readSession}=await vi.importActual('./local-game-config.mjs')
 const root=join(directory.path,'.local-ai','pvp')
 mkdirSync(root,{recursive:true})
 const marker=join(root,'postgres-cutover.json'),archive=join(root,'matches.sqlite')
 writeFileSync(archive,'sealed test fixture')
 if(failure!=='missing')writeFileSync(marker,failure==='malformed'?'{':'{"session":"session-fixture"}')
 const digest=()=>createHash('sha256').update(readFileSync(archive)).digest('hex')
 const before=digest(),files=readdirSync(root)
 vi.mocked(gameSession).mockImplementation(readSession)
 const db=vi.spyOn(database,'connectGameDatabase').mockRejectedValue(Error('isolated test database offline'))
 const runtime={config:{root:directory.path,server:{},preview:{}},httpServer:{},middlewares:{use:vi.fn()}}
 try{
  for(const start of ['configureServer','configurePreviewServer'])
   await expect(arenaPlugin()[start](runtime)).rejects.toThrow(failure==='database unavailable'?'offline':'切換紀錄')
  expect(db).toHaveBeenCalledTimes(failure==='database unavailable'?2:0)
  expect(runtime.middlewares.use).not.toHaveBeenCalled()
  expect(readdirSync(root)).toEqual(files)
  expect(digest()).toBe(before)
 }finally{db.mockRestore();directory.remove()}
})
