import type {ReactNode} from 'react'
import type {PublicSect} from '../../lib/supabase/account'
import {checks, type Mountain} from './catalog'
import {PeakRegistration} from './PeakRegistration'
import {peakComputerHref} from './peakRoute'
import '../../panel-frame.css'

interface MountainCardProps {
  mountain: Mountain
  sect?: PublicSect | null
  directoryStatus: string
  isOwnSect: boolean
  practice: () => void
  practiceAccess: string
  ready: boolean
  playerId?: string
  drawSummary?: ReactNode
}

export function MountainCard({mountain,sect,directoryStatus,isOwnSect,practice,practiceAccess,ready,playerId,drawSummary}: MountainCardProps) {
  const audit = checks[mountain.id]
  const stamp = sect ? ['永久','山門'] : ['資源','山峰']
  const practiceLink = <div className="peak-practice"><button className="challenge" onClick={practice}>單機演武 ↗</button><small title={practiceAccess}>勝負不移轉領地</small></div>
  function renderDetails(poolFacts?: ReactNode) {
    return <div className="mountain-card-details">
      {drawSummary}
      <details className="geo-disclosure"><summary>{poolFacts ? '山峰詳情' : '地理詳情'}</summary>
        {poolFacts}
        <dl><dt>山峰位置</dt><dd>{mountain.latitude.toFixed(5)}° N<br/>{mountain.longitude.toFixed(5)}° E</dd>
          <dt>行政區</dt><dd>{mountain.administrativeAreas.join('、')||'待查證'}</dd>
          <dt>本版名錄排名</dt><dd>{mountain.elevationRank ? '第 '+mountain.elevationRank+' 名' : '區域示例'}</dd>
        </dl>
        <p>OSM 快照名錄。{audit?.coordinateDeltaM!=null ? (audit.coordinateDeltaM<=150?'點位交叉相符':'點位差異待確認')+'，相距 '+audit.coordinateDeltaM+' 公尺。':'座標待第二來源確認。'}{audit?.comparisonElevation!=null && '對照海拔 '+audit.comparisonElevation+' 公尺。'}</p>
        <div className="geo-sources"><a href={mountain.source} target="_blank" rel="noreferrer">山峰來源 ↗</a>
          {mountain.qid && <a href={'https://www.wikidata.org/wiki/'+mountain.qid} target="_blank" rel="noreferrer">對照來源 ↗</a>}</div>
        {poolFacts && practiceLink}
      </details>
      {!poolFacts && practiceLink}
    </div>
  }
  return <article className="mountain-card jade-frame" aria-labelledby="selected-mountain">
    <div className="mountain-card-body">
      <header className="summit-title">
        <div className="peak-name-row">
          <h3 id="selected-mountain">{mountain.name}</h3>
          {!directoryStatus && <span className="mountain-seal">{stamp[0]}<br/>{stamp[1]}</span>}
        </div>
        <p>{mountain.mountainRange} <span aria-hidden="true">·</span> {mountain.elevationMeters.toLocaleString('zh-TW')} m</p>
      </header>
      {directoryStatus ? <p className="peak-notice" role="status">{directoryStatus}</p> : sect ?
        <section className="mountain-sect" aria-label="永久宗門山門">
          <div className="mountain-ownership">
            <span className="sect-crest" aria-hidden="true" style={{color:sect.faction_color}}>{sect.emblem}</span>
            <div><strong>{sect.name}</strong><p>護宗大陣保護中 · 不可佔領</p></div>
          </div>
          <details className="sect-disclosure"><summary>查看宗門</summary>
            <dl><dt>永久山門</dt><dd>{sect.mountain_name}</dd><dt>真人弟子</dt><dd>{sect.member_count.toLocaleString()} 人</dd>
              <dt>宗主</dt><dd>暫未指定</dd>{isOwnSect && <><dt>玩家歸屬</dt><dd>我的宗門</dd></>}
            </dl>
          </details>
        </section> : <PeakRegistration key={playerId??'guest'} mountainId={mountain.id} playerId={playerId} ready={ready}
          onComputerMatch={()=>{location.hash=peakComputerHref(mountain.id)}} renderDetails={renderDetails}/>}
      {(directoryStatus || sect) && renderDetails()}
    </div>
  </article>
}
