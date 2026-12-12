import {isIP,SocketAddress} from 'node:net'

const classified=new WeakMap()

export function peerAddress(socket){
 return socket?.remoteAddress?.replace(/^::ffff:/,'')||'unknown'
}

export function recordRequestAddress(request,address){
 classified.set(request,address)
}

export function requestAddress(request){
 return classified.get(request)??peerAddress(request.socket)
}

function canonicalIP(value){
 const ip=value.trim()
 if(ip.includes('%'))return undefined
 const version=isIP(ip)
 if(version===4)return ip
 if(version===6)return new SocketAddress({address:ip,family:'ipv6'}).address.replace(/^::ffff:/,'')
}

export function trustedProxySource(setting=''){
 if(!setting.trim())return request=>peerAddress(request.socket)
 const addresses=setting.split(',').map(canonicalIP)
 if(addresses.length>32||addresses.some(ip=>!ip))throw Error('Trusted proxies must be explicit IP addresses')
 const trusted=new Set(addresses)

 return request=>{
  const direct=peerAddress(request.socket)
  if(!trusted.has(canonicalIP(request.socket?.remoteAddress??'')))return direct
  const chain=request.headers?.['x-forwarded-for']
  if(typeof chain!=='string'||chain.length>1024)return direct
  // Read only through verified proxy hops. Entries to the left of the client are untrusted.
  for(const hop of chain.split(',').reverse()){
   const address=canonicalIP(hop)
   if(!address)return direct
   if(!trusted.has(address))return address
  }
  return direct
 }
}
