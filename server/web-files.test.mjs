// @vitest-environment node
import {expect,it} from 'vitest'
import {existsSync,mkdtempSync,mkdirSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {tmpdir} from 'node:os'
import {isFileServingAllowed,normalizePath,resolveConfig} from 'vite'
import {checkPublicAssets,privateFiles} from './web-files.mjs'

it('applies the Vite file policy to private paths and still serves public portraits',async()=>{
 const config=await resolveConfig({configFile:false,server:{fs:{strict:true,allow:[process.cwd()],deny:privateFiles}}},'serve')
 const allowed=path=>isFileServingAllowed(config,'/@fs/'+normalizePath(resolve(path)))
 for(const path of ['.env.local','.codex-attachments/example.png','art/reference/art02/example.png',
  'docs/art03_1/portable/check.glb','.local-ai/backup/game.dump','art/third-party/review.blend','fixture.credential'])
  expect(allowed(path),path).toBe(false)
 expect(allowed('public/portraits/GENERAL/cardinal-red.webp')).toBe(true)
})
it('checks copied public assets separately from the source file policy',()=>{
 const root=mkdtempSync(join(tmpdir(),'dao-public-check-'))
 const avatars=join(root,'avatars'),avatar=join(avatars,'jade.svg'),backup=join(root,'example.dump')
 try{
  mkdirSync(avatars);writeFileSync(avatar,'fixture')
  expect(()=>checkPublicAssets(root)).not.toThrow()
  writeFileSync(backup,'fixture')
  expect(()=>checkPublicAssets(root)).toThrow('Unapproved public asset')
 }finally{
  unlinkSync(avatar);rmdirSync(avatars)
  if(existsSync(backup))unlinkSync(backup)
  rmdirSync(root)
 }
})
