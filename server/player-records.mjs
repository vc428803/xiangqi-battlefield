
import {respondIfLimited} from './auth.mjs'
import {hostTraffic} from './traffic.mjs'
const size=20
const current='xiangqi-capture-v1'
const identifiers={private:/^private:[0-9a-f]{16}$/,peak:/^peak:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/}
export async function postgresRecords(db,player,mode,cursor,scoped=false){
 const args=[player,mode,current]
 const source=scoped==='cloud'?'dao_game.cloud_own_results':scoped?'dao_acceptance.own_results':'dao_game.player_results'
 const base=' from '+source+' where player=$1 and mode=$2 and ruleset_version=$3'
 // A single snapshot keeps the first page and totals consistent during a concurrent settlement.
 const {rows}=await db.query(`with page as (
  select mode||':'||match_id key,ended::float8 ended,started::float8 started,opponent,mountain,plies,reason,outcome
  ${base} ${cursor?'and (ended,match_id)<($4::bigint,$5::text)':''}
  order by ended desc,match_id desc limit 21)
  select coalesce((select jsonb_agg(p order by p.ended desc,p.key desc) from page p),'[]') page,
  ${cursor?'null':`(select jsonb_build_object('count',count(*),'wins',count(*) filter(where outcome='W'),
   'losses',count(*) filter(where outcome='L'),'draws',count(*) filter(where outcome='D')) ${base})`} summary`,
  cursor?[...args,cursor.ended,cursor.key.split(':')[1]]:args)
 return makePage(rows[0].page,rows[0].summary)
}
export function makePage(rows,totals){
 const page=rows.slice(0,size),last=page.at(-1)
 return {page,next:rows.length>size?{ended:last.ended,key:last.key}:null,
  summary:totals?{...totals,rate:totals.count?totals.wins/totals.count:null}:null}
}
// A cursor is valid only as a pair for the selected category.
function parseRecordsQuery(params) {
  const mode = params.get('mode')
  if (!Object.hasOwn(identifiers, mode) || params.has('version')) return null

  const key = params.get('key')
  const ended = params.get('ended')
  if (key === null && ended === null) return { mode, cursor: null }
  if (key === null || ended === null || !identifiers[mode].test(key) || !/^\d{1,15}$/.test(ended)) return null
  return { mode, cursor: { key, ended: Number(ended) } }
}

export function recordsApi({ authenticate, read }) {
  const traffic = hostTraffic(authenticate)
  const pendingFirstPages = new Map()

  function readFirstPage(player, mode) {
    const key = player + '/' + mode
    if (!pendingFirstPages.has(key)) {
      const request = Promise.resolve(read(player, mode, null))
        .finally(() => pendingFirstPages.delete(key))
      pendingFirstPages.set(key, request)
    }
    return pendingFirstPages.get(key)
  }

  return async (req, res, next) => {
    if (req.url?.split('?', 1)[0] !== '/pvp/records') return next()
    const url = new URL(req.url, 'http://localhost')
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Content-Type', 'application/json')
    function fail(status) {
      res.statusCode = status
      res.end('{}')
    }

    if (req.method !== 'GET') return fail(405)
    const query = parseRecordsQuery(url.searchParams)
    if (!query) return fail(400)
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
    if (!token) return fail(401)

    let release
    try {
      release = traffic.http(req, 'read')
      const user = await authenticate(token, 'http')
      if (!user) return fail(401)
      if (!read) return fail(503)
      traffic.player(user.id, 'read')

      const { mode, cursor } = query
      const page = cursor
        ? await read(user.id, mode, cursor)
        : await readFirstPage(user.id, mode)
      res.end(JSON.stringify(page))
    } catch (error) {
      if (!respondIfLimited(res, error)) fail(503)
    } finally {
      release?.()
    }
  }
}
