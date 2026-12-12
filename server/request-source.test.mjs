// @vitest-environment node
import {expect,it} from 'vitest'
import {recordRequestAddress,requestAddress,trustedProxySource} from './request-source.mjs'
import {createTraffic} from './traffic.mjs'

const request=(remoteAddress,chain)=>({socket:{remoteAddress},headers:{'x-forwarded-for':chain}})

it('keeps the socket address unless a trusted immediate proxy is configured',()=>{
 const incoming=request('192.0.2.10','203.0.113.9')
 expect(trustedProxySource()(incoming)).toBe('192.0.2.10')
 expect(trustedProxySource('192.0.2.11')(incoming)).toBe('192.0.2.10')
})

it('uses the nearest client address only through trusted hops',()=>{
 const source=trustedProxySource('192.0.2.10,2001:db8::1')
 expect(source(request('::ffff:192.0.2.10','198.51.100.4, 203.0.113.9, 2001:0db8::1'))).toBe('203.0.113.9')
 expect(source(request('2001:db8::1','2001:0db8:0000::2'))).toBe('2001:db8::2')
})

it('falls back on incomplete or malformed trusted chains and rejects wildcard configuration',()=>{
 const source=trustedProxySource('192.0.2.10')
 for(const chain of [undefined,'192.0.2.10','203.0.113.9,', ['203.0.113.9'], 'a'.repeat(1025)])
  expect(source(request('192.0.2.10',chain))).toBe('192.0.2.10')
 expect(()=>trustedProxySource('0.0.0.0/0')).toThrow('explicit IP addresses')
})

it('keeps separate HTTP source limits for clients behind a verified proxy',()=>{
 const source=trustedProxySource('192.0.2.10'),traffic=createTraffic(()=>0)
 const first=request('192.0.2.10','203.0.113.9'),second=request('192.0.2.10','203.0.113.10')
 for(const incoming of [first,second])recordRequestAddress(incoming,source(incoming))
 expect(requestAddress(second)).toBe('203.0.113.10')
 const releases=Array.from({length:3},()=>traffic.http(first,'read'))
 try{
  expect(()=>traffic.http(first,'read')).toThrow()
  releases.push(traffic.http(second,'read'))
 }finally{releases.forEach(release=>release())}
})
