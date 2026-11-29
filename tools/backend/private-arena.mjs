import {readFileSync} from 'node:fs'
import {isIPv4} from 'node:net'
import {preview} from 'vite'

// One private game host for both devices. TLS credentials stay in the ignored local directory.
const host=process.env.DAO_PVP_LAN_IP??''
if(!isIPv4(host)||!(/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host))){
 throw Error('DAO_PVP_LAN_IP must be the private IPv4 address of this game host')
}
const https={key:readFileSync('.local-ai/pvp-tls/key.pem'),cert:readFileSync('.local-ai/pvp-tls/cert.pem')}
const server=await preview({preview:{host,port:5173,strictPort:true,https}})
server.printUrls()
