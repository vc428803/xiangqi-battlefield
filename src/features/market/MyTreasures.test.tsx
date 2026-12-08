import {cleanup,render,screen,within} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import MyTreasures from './MyTreasures'
import {readTreasureCollection,type OwnedTreasure} from './useMarket'

vi.mock('./useMarket',()=>({readTreasureCollection:vi.fn()}))
const read=vi.mocked(readTreasureCollection)
const item:OwnedTreasure={id:'bba09b22-c507-4ec6-8cbf-7253f42daeb0',name:'潮音玉珮',motif:'jade',
 acquiredAt:'2026-12-07T00:00:00Z',acquisition:'draw',activeAuctionId:null,
 origin:{mountainId:'osm-123',mountainName:'玉山東峰',milestone:100,awardedAt:'2026-12-07T00:00:00Z'}}

afterEach(()=>{cleanup();read.mockReset()})

it('shows the source and time of a received prize and opens a separate listing step',async()=>{
 read.mockResolvedValueOnce({items:[item],next:null})
 render(<MyTreasures player="owner" selected={item.id}/>)
 const card=within(await screen.findByRole('listitem'))
 expect(card.getByRole('heading',{name:item.name})).toBeInTheDocument()
 expect(card.getByText('取得山峰')).toBeInTheDocument()
 expect(card.getByText('可上架')).toBeInTheDocument()
 expect(card.getByRole('link',{name:'玉山東峰'})).toHaveAttribute('href','#peak-draws/osm-123')
 expect(card.getByRole('link',{name:'前往上架'})).toHaveAttribute('href','#market/list/'+item.id)
 expect(screen.queryByRole('button',{name:'上架寶物'})).not.toBeInTheDocument()
 expect(read).toHaveBeenCalledWith('owner',expect.any(AbortSignal),'',item.id)
})

it('links an active listing and omits actions when a new viewer does not own the item',async()=>{
 read.mockResolvedValueOnce({items:[{...item,activeAuctionId:item.id,acquisition:'auction'}],next:null})
  .mockResolvedValueOnce({items:[],next:null})
 const page=render(<MyTreasures player="owner" selected={item.id}/>)
 expect(await screen.findByText('拍賣中')).toBeInTheDocument()
 expect(screen.getByText('原產山峰')).toBeInTheDocument()
 expect(screen.getByRole('link',{name:'查看拍賣'})).toHaveAttribute('href','#market/'+item.id)
 page.rerender(<MyTreasures player="visitor" selected={item.id}/>)
 expect(screen.queryByRole('heading',{name:item.name})).not.toBeInTheDocument()
 expect(await screen.findByText('這件寶物目前不在你的庫存。')).toBeInTheDocument()
 expect(screen.queryByRole('link',{name:'查看拍賣'})).not.toBeInTheDocument()
})
