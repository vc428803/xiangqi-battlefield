import {execFile} from 'node:child_process'
import {readFileSync,realpathSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {promisify} from 'node:util'

export function localCluster(root,session){
 if(!/^session-[A-Za-z0-9]+$/.test(session??''))throw Error('Select an existing local DAO_PEAK_SESSION')
 const data=realpathSync(join(root,session,'data'))
 if(resolve(data)!==resolve(realpathSync(root),session,'data'))throw Error('Unexpected cluster directory')
 const [,recorded,,portText]=readFileSync(join(data,'postmaster.pid'),'utf8').split(/\r?\n/)
 const port=Number(portText)
 if(resolve(recorded)!==resolve(data)||!Number.isInteger(port)||port<1||port>65535)
  throw Error('Invalid local postmaster metadata')
 return {data,port}
}

export async function localPassword(file){
 const shell=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
 const command="$ErrorActionPreference='Stop'; $s=Get-Content -Raw -LiteralPath $env:DAO_LOCAL_PG_CREDENTIAL | ConvertTo-SecureString; [Console]::Write(([PSCredential]::new('local',$s)).GetNetworkCredential().Password)"
 try{
  const {stdout}=await promisify(execFile)(shell,['-NoProfile','-NonInteractive','-Command',command],{
   env:{...process.env,DAO_LOCAL_PG_CREDENTIAL:file},windowsHide:true,timeout:5000,
  })
  if(stdout)return stdout
 }catch{ /* Child output must never reach the operator log. */ }
 throw Error('Unable to unlock the selected local PostgreSQL credential')
}
