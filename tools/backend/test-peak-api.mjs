import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import pg from 'pg'
import {peakApi} from '../../server/peak-api.mjs'
const db=new pg.Pool({host:'127.0.0.1',port:Number(process.argv[2]),database:'dao_peak_test',user:'dao_test_admin'})
const fixture=(await db.query('select fixture_player(4001) id,test_peak(70) peak')).rows[0]
const authenticate=async token=>token==='local-test-session'?{id:fixture.id,name:'測試弟子'}:null
const api=peakApi(db,authenticate)
const host=createServer((req,res)=>void api(req,res,()=>{res.statusCode=404;res.end()}))
host.listen(0,'127.0.0.1');await once(host,'listening')
const base='http://127.0.0.1:'+host.address().port+'/peak-api/'
const headers={authorization:'Bearer local-test-session'}
try{
 assert.equal((await fetch(base+'enter/'+fixture.peak,{method:'POST'})).status,401)
 assert.equal((await fetch(base+'status/'+fixture.peak)).status,200)
 assert.equal((await fetch(base+'enter/'+fixture.peak,{method:'POST',headers,body:JSON.stringify({player:'untrusted'})})).status,400)
 // Isolate this fixture from earlier randomly selected seats in the cloned baseline.
 await db.query('truncate dao_peak.applications,dao_peak.actions,dao_peak.entries,dao_peak.seats,dao_peak.matches,dao_peak.days,dao_peak.pools')
 assert.equal((await fetch(base+'enter/'+fixture.peak,{method:'POST',headers})).status,200)
 assert.equal((await (await fetch(base+'status/'+fixture.peak,{headers})).json()).status,'waiting')
 assert.equal((await (await fetch(base+'status/'+fixture.peak)).json()).status,'idle')
 assert.equal((await fetch(base+'cancel/'+fixture.peak,{method:'POST',headers})).status,200)
 console.log('Acceptance HTTP adapter passed: anonymous read, signup denied, body rejected, verified profile entry, private status and cancellation.')
}finally{host.closeAllConnections();await new Promise(r=>host.close(r));await db.end()}
