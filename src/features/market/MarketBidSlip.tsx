import {useEffect, useId, useRef, useState, type FormEvent} from 'react'
import {useCountdown} from '../../lib/useCountdown'
import {BidAmountInk} from './BidAmountInk'
import {BidFoldCorner} from './BidFoldCorner'
import {formatStoneAmount} from './marketFormat'
import type {Auction} from './useMarket'
import './bid-slip.css'

const maximumBid = 1_000_000_000
const phaseLabels = {writing: '落筆', folded: '已封紙', sent: '已入籃'}

type BidSlipState =
  | {phase: 'writing'; draft: string}
  | {phase: 'folded'; draft: string; amount: number}
  | {phase: 'sent'; amount: number}

function parseBidAmount(draft: string) {
  if (!/^[0-9]{1,10}$/.test(draft)) return null
  const amount = Number(draft)
  return amount > 0 && amount <= maximumBid ? amount : null
}

interface BidSlipProps {
  lot: string
  signer: string
  startPrice: number
  recorded?: number | null
  busy: boolean
  onBid: (amount: number) => Promise<boolean>
}

export function MarketBidSlip({lot, signer, startPrice, recorded = null, busy, onBid}: BidSlipProps) {
  const [localSlip, setLocalSlip] = useState<BidSlipState>({phase: 'writing', draft: ''})
  const [error, setError] = useState('')
  const slip: BidSlipState = recorded === null ? localSlip : {phase: 'sent', amount: recorded}
  const phase = slip.phase
  const id = useId()
  const paper = useRef<HTMLDivElement>(null)
  const amountField = useRef<HTMLInputElement>(null)
  const submitButton = useRef<HTMLButtonElement>(null)
  const receipt = useRef<HTMLParagraphElement>(null)
  const restoreFocus = useRef(false)
  const submissionPending = useRef(false)

  useEffect(() => {
    if (!restoreFocus.current) return
    restoreFocus.current = false
    const targets = {writing: amountField, folded: submitButton, sent: receipt}
    targets[phase].current?.focus({preventScroll: true})
  }, [phase])

  function openPhase(next: BidSlipState) {
    restoreFocus.current = true
    setLocalSlip(next)
    setError('')
  }

  function updateDraft(value: string) {
    setLocalSlip({phase: 'writing', draft: value.normalize('NFKC')})
    setError('')
  }

  function foldPaper(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (slip.phase !== 'writing') return
    const amount = parseBidAmount(slip.draft)
    if (amount === null || amount < startPrice) {
      setError(amount === null
        ? '請填寫 1 到 10 億之間的整數靈石。'
        : '出價至少需 ' + formatStoneAmount(startPrice) + ' 顆靈石。')
      amountField.current?.focus()
      return
    }
    openPhase({phase: 'folded', draft: slip.draft, amount})
  }

  async function submitBid() {
    if (slip.phase !== 'folded' || slip.amount < startPrice || busy || submissionPending.current) return
    const {amount} = slip
    submissionPending.current = true
    setError('')
    try {
      if (await onBid(amount)) openPhase({phase: 'sent', amount})
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      setError(cause instanceof Error ? cause.message : '未收到投標確認，請重試。')
    } finally {
      submissionPending.current = false
    }
  }

  return (
    <section className="market-desk" aria-labelledby={id + '-title'} data-slip-phase={phase}>
      <header className="bid-desk-heading">
        <h3 id={id + '-title'}>投標符紙</h3>
        <span className="bid-desk-stage">{phaseLabels[phase]}</span>
      </header>
      <form className="market-bid" noValidate onSubmit={foldPaper}>
        <div className="bid-paper" ref={paper}>
          <div className="bid-slip-writing" aria-hidden={slip.phase !== 'writing'}>
            <p className="bid-slip-lot">{lot}</p>
            {slip.phase === 'writing' ? (
              <>
                <label className="bid-slip-label" htmlFor={id + '-amount'}>出價金額</label>
                <div className="bid-slip-ink">
                  <div className="bid-slip-ink-control">
                    <input
                      ref={amountField}
                      id={id + '-amount'}
                      name="amount"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      minLength={1}
                      maxLength={10}
                      required
                      spellCheck={false}
                      placeholder="填寫數量"
                      value={slip.draft}
                      aria-describedby={id + '-minimum'}
                      aria-invalid={!!error}
                      onChange={event => updateDraft(event.target.value)}
                    />
                    <BidAmountInk field={amountField} value={slip.draft}/>
                  </div>
                  <span>靈石</span>
                </div>
              </>
            ) : (
              <div className="bid-slip-imprint">{formatStoneAmount(slip.amount)} <span>靈石</span></div>
            )}
            <div className="bid-slip-signature"><span>落款</span><strong>{signer}</strong></div>
            {slip.phase === 'writing' && <BidFoldCorner paper={paper}/>}
          </div>
          {slip.phase !== 'writing' && (
            <div className="bid-slip-folded" aria-hidden="true">
              <i className="bid-flap bid-flap-left"/>
              <i className="bid-flap bid-flap-right"/>
              <i className="bid-flap bid-flap-top"/>
              <span>山海<br/>符契</span>
            </div>
          )}
        </div>

        {slip.phase === 'writing' && (
          <>
            <p id={id + '-minimum'} className="bid-minimum">起標價 <strong>{formatStoneAmount(startPrice)}</strong> 顆靈石</p>
            <p className="bid-minimum">每人限投一次。出價金額保密，截止後才會決定得標者。</p>
          </>
        )}
        {slip.phase === 'folded' && (
          <div className="bid-slip-confirm">
            <p className="bid-confirm-heading">確認出價 <strong>{formatStoneAmount(slip.amount)}</strong> 顆靈石</p>
            <p className="bid-minimum">投標金額會保留至截止，未得標時全額退回。</p>
            <div className="bid-slip-actions">
              <button
                className="bid-desk-secondary"
                type="button"
                disabled={busy}
                onClick={() => openPhase({phase: 'writing', draft: slip.draft})}
              >
                展開修改
              </button>
              <button
                className="bid-desk-primary"
                ref={submitButton}
                type="button"
                disabled={busy || slip.amount < startPrice}
                onClick={() => void submitBid()}
              >
                {busy ? '正在確認…' : '投入藍籃'}
              </button>
            </div>
          </div>
        )}
        {slip.phase === 'sent' && (
          <div className="bid-slip-confirm">
            <p className="bid-confirm-heading" ref={receipt} role="status" tabIndex={-1}>
              投標已確認 · {formatStoneAmount(slip.amount)} 顆靈石
            </p>
          </div>
        )}
      </form>
      {error && <p role="alert" className="bid-slip-note">{error}</p>}
    </section>
  )
}

export function AuctionBidDesk({
  auction, end, signer, busy, onBid,
}: {auction: Auction; end: number; signer: string; busy: boolean; onBid: BidSlipProps['onBid']}) {
  const remaining = useCountdown(end)
  if (auction.status !== 'active' || !remaining) return null
  if (auction.isSeller) return <p className="market-owner-notice">你的寶物正在競標。</p>

  return (
    <MarketBidSlip
      lot={auction.name}
      signer={signer}
      startPrice={auction.startPrice}
      recorded={auction.mine}
      busy={busy}
      onBid={onBid}
    />
  )
}
