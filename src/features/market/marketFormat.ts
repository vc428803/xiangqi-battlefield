const marketDate = new Intl.DateTimeFormat('zh-TW', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Taipei',
})
const marketNumber = new Intl.NumberFormat('zh-TW')

export const auctionStatusText = {active: '競標中', ended: '已成交', failed: '已流標'}

export function formatMarketDate(timestamp: string) {
  return marketDate.format(Date.parse(timestamp))
}

export function formatStoneAmount(amount: number | string) {
  return marketNumber.format(typeof amount === 'string' ? BigInt(amount) : amount)
}
