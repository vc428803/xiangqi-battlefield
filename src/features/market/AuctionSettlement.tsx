import {useId, useRef} from 'react'
import {formatStoneAmount} from './marketFormat'
import type {Auction} from './useMarket'
import './auction-settlement.css'

const receiptCopy = {
  won: {title: '得標', detail: '寶物已入庫。', amountLabel: '本場扣款'},
  refund: {title: '未得標', detail: '本場保留的靈石已全額退回。', amountLabel: '退回靈石'},
  sale: {title: '已成交', detail: '寶物已交付，款項已入帳。', amountLabel: '賣家實收'},
}

export function AuctionSettlement({
  auction, revealing, onRevealEnd,
}: {auction: Auction; revealing: boolean; onRevealEnd: () => void}) {
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const skip = useRef<HTMLButtonElement>(null)
  const receipt = auction.receipt
  const payment = receipt && receipt.kind !== 'unsold' ? receipt : null
  const title = payment ? receiptCopy[payment.kind].title : auction.status === 'failed' ? '流標' : '已成交'
  const detail = payment ? receiptCopy[payment.kind].detail : receipt?.kind === 'unsold'
    ? '寶物已返還你的庫存。'
    : auction.status === 'failed' ? '本場無人出價。' : null

  function finishReveal() {
    if (document.activeElement === skip.current) heading.current?.focus({preventScroll: true})
    onRevealEnd()
  }

  return (
    <section className="auction-settlement" aria-labelledby={id} data-reveal={revealing ? 'playing' : 'static'}>
      <div className="auction-settlement-sheet">
        <div className="auction-settlement-result">
          <h3 id={id} ref={heading} tabIndex={-1}>{title}</h3>
          {detail && <p>{detail}</p>}
          {receipt && (
            <dl className="auction-settlement-receipt">
              <div><dt>寶物</dt><dd>{auction.name}</dd></div>
              {payment && (
                <div>
                  <dt>{receiptCopy[payment.kind].amountLabel}</dt>
                  <dd>{formatStoneAmount(payment.amount)} 顆靈石</dd>
                </div>
              )}
            </dl>
          )}
        </div>
        {revealing && (
          <i
            className="auction-settlement-seal"
            aria-hidden="true"
            onAnimationEnd={finishReveal}
          >
            <span>封</span>
          </i>
        )}
      </div>
      {revealing && (
        <button ref={skip} className="auction-settlement-skip" type="button" onClick={finishReveal}>
          跳過揭榜動畫
        </button>
      )}
    </section>
  )
}
