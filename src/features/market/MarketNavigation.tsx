import {useState} from 'react'
import type {PageNavigation} from './marketBrowse'

export function MarketSearch({search, onSearch, label, submitLabel, clearLabel, disabled}: {
  search: string
  onSearch: (value: string) => void
  label: string
  submitLabel: string
  clearLabel: string
  disabled?: boolean
}) {
  const [draft, setDraft] = useState(search)
  return <form className="market-catalog-search" onSubmit={event => {
    event.preventDefault()
    if (disabled) return
    const query = draft.trim()
    setDraft(query)
    onSearch(query)
  }}>
    <label>{label}<input type="search" maxLength={60} value={draft} disabled={disabled}
      onChange={event => setDraft(event.target.value)}/></label>
    <button type="submit" disabled={disabled}>{submitLabel}</button>
    {search && <button type="button" disabled={disabled} onClick={() => {
      setDraft('')
      onSearch('')
    }}>{clearLabel}</button>}
  </form>
}

export function MarketPagination({cursors, next, label, onPageChange, disabled}: {
  cursors: PageNavigation['cursors']
  next?: string | null
  label: string
  onPageChange: (cursors: PageNavigation['cursors']) => void
  disabled?: boolean
}) {
  const page = cursors.length
  if (page === 1 && !next) return null
  return <div className="market-activity-navigation" aria-label={label}>
    {page > 1 && <button type="button" disabled={disabled} onClick={() => onPageChange(cursors.slice(0, -1))}>上一頁</button>}
    <span aria-live="polite">第 {page} 頁</span>
    {next && <button type="button" disabled={disabled} onClick={() => onPageChange([...cursors, next])}>下一頁</button>}
  </div>
}
