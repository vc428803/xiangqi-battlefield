export type PageNavigation = {search: string; cursors: readonly (string | null)[]}
export type CatalogNavigation = PageNavigation & {category: 'active' | 'closed'}

export const initialCatalog: CatalogNavigation = {category: 'active', search: '', cursors: [null]}

export function marketPageQuery({search, cursors, category}: PageNavigation & {category?: CatalogNavigation['category']}) {
  const query = new URLSearchParams()
  if (category === 'closed') query.set('category', category)
  if (search) query.set('q', search)
  const after = cursors.at(-1)
  if (after) query.set('after', after)
  return query.size ? '?' + query.toString() : ''
}
