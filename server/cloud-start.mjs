import {startCloud} from './cloud-host.mjs'

try{
 await startCloud(process.env)
}catch{
 console.error('Cloud host failed startup checks. Verify the isolated database schema, credential and HTTPS configuration.')
 process.exitCode=1
}
