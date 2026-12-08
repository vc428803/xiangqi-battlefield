import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import {MarketBidSlip} from './MarketBidSlip'

const props={lot:'潮音玉珮',signer:'海客甲',startPrice:2,busy:false}
const input=()=>screen.getByRole('textbox',{name:'出價金額'})
afterEach(cleanup)

it('restores only the buyer’s sealed bid as a read-only receipt',()=>{
 const onBid=vi.fn<(amount:number)=>Promise<boolean>>()
 render(<MarketBidSlip {...props} recorded={2} onBid={onBid}/>)
 expect(screen.getByRole('status')).toHaveTextContent('2 顆靈石')
 expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
 expect(screen.queryByRole('button')).not.toBeInTheDocument()
 expect(onBid).not.toHaveBeenCalled()
})

it('asks the player to write and fold before sending the exact amount once',async()=>{
 const onBid=vi.fn<(amount:number)=>Promise<boolean>>().mockResolvedValue(true)
 render(<MarketBidSlip {...props} onBid={onBid}/>)
 expect(input()).toHaveValue('')
 expect(screen.getByText('海客甲')).toBeInTheDocument()
 fireEvent.change(input(),{target:{value:'００１２'}})
 fireEvent.click(screen.getByRole('button',{name:'摺起符紙'}))
 expect(screen.getByText(/確認出價/)).toHaveTextContent('12 顆靈石')
 expect(onBid).not.toHaveBeenCalled()
 fireEvent.click(screen.getByRole('button',{name:'展開修改'}))
 expect(input()).toHaveValue('0012')
 fireEvent.change(input(),{target:{value:'17'}})
 fireEvent.click(screen.getByRole('button',{name:'摺起符紙'}))
 fireEvent.click(screen.getByRole('button',{name:'投入藍籃'}))
 expect(await screen.findByRole('status')).toHaveTextContent('投標已確認 · 17 顆靈石')
 expect(onBid).toHaveBeenCalledExactlyOnceWith(17)
})

it('rejects amounts below the published starting price',()=>{
 const onBid=vi.fn<(amount:number)=>Promise<boolean>>().mockResolvedValue(true)
 render(<MarketBidSlip {...props} onBid={onBid}/>)
 fireEvent.change(input(),{target:{value:'1'}})
 fireEvent.click(screen.getByRole('button',{name:'摺起符紙'}))
 expect(screen.getByRole('alert')).toHaveTextContent('出價至少需 2 顆靈石')
 expect(screen.queryByRole('button',{name:'投入藍籃'})).not.toBeInTheDocument()
 expect(onBid).not.toHaveBeenCalled()
})

it('keeps unconfirmed bids folded, and never silently converts punctuation to digits',async()=>{
 const onBid=vi.fn<(amount:number)=>Promise<boolean>>().mockRejectedValue(Error('連線中斷'))
 render(<MarketBidSlip {...props} onBid={onBid}/>)
 fireEvent.change(input(),{target:{value:'2.5'}})
 fireEvent.click(screen.getByRole('button',{name:'摺起符紙'}))
 expect(screen.getByRole('alert')).toHaveTextContent('整數')
 expect(onBid).not.toHaveBeenCalled()
 fireEvent.change(input(),{target:{value:'25'}})
 fireEvent.click(screen.getByRole('button',{name:'摺起符紙'}))
 fireEvent.click(screen.getByRole('button',{name:'投入藍籃'}))
 await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('連線中斷'))
 expect(screen.getByRole('button',{name:'投入藍籃'})).toBeEnabled()
 expect(onBid).toHaveBeenCalledExactlyOnceWith(25)
})
