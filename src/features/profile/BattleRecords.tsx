import { useState } from 'react'
import { formatHistoryTime } from './historyTime'
import { useBattleRecords, type FirstPageCache, type RecordMode } from './useBattleRecords'

const modes = { peak: '山峰對決', private: '私人好友對決' }
const outcomes = { W: '勝', L: '敗', D: '和' }
const reasons: Record<string, string> = {
  'general-captured': '吃掉掌門',
  timeout: '超時',
  resignation: '投降',
  repetition: '重複局面',
  'no-progress': '無進展',
}

function percent(rate: number | null) {
  return rate === null ? '—' : (100 * rate).toLocaleString('zh-TW', { maximumFractionDigits: 1 }) + '%'
}

function Results({ mode, firstPages }: { mode: RecordMode; firstPages: FirstPageCache }) {
  const { records, isLoading, error, retry, loadMore } = useBattleRecords(mode, firstPages)
  const summary = records?.summary
  return <>
    {error && <p role="alert">{error} {!summary && <button onClick={retry}>重試</button>}</p>}
    {isLoading && <p role="status">讀取戰績中…</p>}
    {summary && <>
      <dl className="record-totals">
        <div><dt>總勝率</dt><dd>{percent(summary.rate)}</dd></div>
        <div><dt>累計對局數</dt><dd>{summary.count}</dd></div>
        <div><dt>勝場</dt><dd>{summary.wins}</dd></div>
        <div><dt>敗場</dt><dd>{summary.losses}</dd></div>
        <div><dt>和局</dt><dd>{summary.draws}</dd></div>
      </dl>
      <p>勝率以全部有效完成對局為分母，包含和局。</p>
      {summary.count > 0 ? <>
        <h4>歷史對局</h4>
        <ol className="record-list">
          {records.page.map(game => <li key={game.key}>
            <strong>{outcomes[game.outcome]} · {game.opponent ?? '對手名稱未留存'}</strong><br/>
            {game.key.startsWith('peak:') ? modes.peak : modes.private}{game.mountain && ' · ' + game.mountain}
            {' · '}{game.plies} 手 · {reasons[game.reason] ?? game.reason}<br/>
            開始 {formatHistoryTime(game.started)}<br/>結束 {formatHistoryTime(game.ended)}
          </li>)}
        </ol>
        {records.next && <button disabled={isLoading} onClick={loadMore}>載入較早對局</button>}
      </> : <p>此分類尚無有效完成對局。</p>}
    </>}
  </>
}

export function BattleRecords() {
  const [mode, setMode] = useState<RecordMode>('private')
  const [firstPages] = useState<FirstPageCache>(() => new Map())
  return <section aria-label="論道戰績">
    <h3>論道戰績</h3>
    <div className="record-filters">
      <label>對戰分類 <select value={mode} onChange={event => {
        const value = event.target.value
        if (value === 'peak' || value === 'private') setMode(value)
      }}>
        <option value="peak">{modes.peak}</option>
        <option value="private">{modes.private}</option>
      </select></label>
    </div>
    <Results key={mode} mode={mode} firstPages={firstPages}/>
  </section>
}
