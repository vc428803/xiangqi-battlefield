const itemId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

export type MarketRoute =
  | {view: 'catalog' | 'activity'}
  | {view: 'auction' | 'listing'; id: string}
  | {view: 'collection'; id?: string}

export function matchMarketRoute(hash: string): MarketRoute | null {
  const [root, page, id, extra] = hash.split('/')
  if (root !== '#market' || extra !== undefined) return null
  if (page === undefined) return {view: 'catalog'}
  if (page === 'mine' && id === undefined) return {view: 'activity'}
  if (page === 'treasures' && (id === undefined || itemId.test(id))) return {view: 'collection', id}
  if (page === 'list' && id && itemId.test(id)) return {view: 'listing', id}
  if (id === undefined && itemId.test(page)) return {view: 'auction', id: page}
  return null
}

export const treasureCollectionHref = '#market/treasures'
