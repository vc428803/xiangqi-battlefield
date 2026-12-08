import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react'
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {account} from '../../lib/supabase/account'
import PeakDraws from './PeakDraws'
import {readPeakDrawRoster,readPeakDraws,watchPeakDraws,type PeakDrawDirectory} from './useMarket'

vi.mock('../../lib/supabase/account',async()=>{
 const {createStore}=await import('zustand/vanilla')
 return {account:{store:createStore(()=>({id:'red',phase:'ready'}))}}
})
vi.mock('./useMarket',()=>({readPeakDraws:vi.fn(),watchPeakDraws:vi.fn(),readPeakDrawRoster:vi.fn()}))
vi.mock('./PeakDrawScene',()=>({default:()=>null}))
const read=vi.mocked(readPeakDraws)
const watch=vi.mocked(watchPeakDraws)
const roster=vi.mocked(readPeakDrawRoster)
const directory:PeakDrawDirectory={
 updatedAt:'2026-12-06T00:00:00Z',
 recentDraws:[],
 peaks:[
  {id:'near',name:'玉山東峰',target:100,progress:99,remaining:1,hasTicket:true,waitingDraw:1,waitingAward:0},
  {id:'far',name:'七星山',target:100,progress:0,remaining:100,hasTicket:false,waitingDraw:0,waitingAward:0},
 ],
}
const issued={
 ...directory,recentDraws:[{mountain:'near',name:'玉山東峰',milestone:100,batch:100,
  drawnAt:directory.updatedAt,awardedAt:directory.updatedAt,candidateCount:2,isWinner:true,
  canViewRoster:true,awardItemId:'bba09b22-c507-4ec6-8cbf-7253f42daeb0',prize:{name:'潮音玉珮',motif:'jade' as const}}],
} satisfies PeakDrawDirectory

beforeEach(()=>{
 read.mockReset()
 watch.mockReset()
 roster.mockReset()
 watch.mockImplementation(async(_player,_signal,notify)=>{
  notify(true)
  await new Promise<void>(()=>{})
 })
 account.store.setState({id:'red',phase:'ready'})
})
afterEach(()=>{cleanup();vi.restoreAllMocks()})

it('shows remaining matches and personal eligibility, and filters without extra requests',async()=>{
 read.mockResolvedValueOnce(directory)
 const visit=vi.fn()
 render(<PeakDraws visit={visit}/>)
 const first=(await screen.findAllByRole('listitem'))[0]!
 expect(within(first).getByRole('progressbar',{name:'玉山東峰本批累積'})).toHaveAttribute('value','99')
 expect(first).toHaveTextContent('還差 1 場抽選')
 expect(first).toHaveTextContent('已取得本批抽選資格')
 expect(first).toHaveTextContent('1 件保留至後續抽選')
 fireEvent.click(screen.getByRole('button',{name:'我的靈籤 1'}))
 expect(screen.getAllByRole('listitem')).toHaveLength(1)
 expect(screen.getByRole('button',{name:'我的靈籤 1'})).toHaveAttribute('aria-pressed','true')
 fireEvent.click(screen.getByRole('button',{name:'全部山峰'}))
 fireEvent.change(screen.getByRole('searchbox',{name:'搜尋山峰'}),{target:{value:'七星'}})
 expect(screen.queryByRole('heading',{name:'玉山東峰'})).not.toBeInTheDocument()
 expect(screen.getByText('本批尚未取得資格')).toBeInTheDocument()
 fireEvent.click(screen.getByRole('button',{name:'前往山峰'}))
 expect(visit).toHaveBeenCalledWith('far')
 expect(read).toHaveBeenCalledTimes(1)
})

it('adds only one batch of mountains at a time and searches beyond the rendered cards',async()=>{
 const peaks=Array.from({length:25},(_,index)=>({
  ...directory.peaks[0]!,id:String(index),name:'測試山峰 '+(index+1),hasTicket:false,
 }))
 read.mockResolvedValueOnce({...directory,peaks})
 render(<PeakDraws visit={vi.fn()}/>)
 const progress=await screen.findByRole('region',{name:'山峰進度'})
 const panel=within(progress)
 expect(await panel.findAllByRole('listitem')).toHaveLength(12)
 expect(panel.getByRole('status')).toHaveTextContent('已顯示 12／25 座山峰')
 fireEvent.click(panel.getByRole('button',{name:'再顯示 12 座山峰'}))
 expect(panel.getAllByRole('listitem')).toHaveLength(24)
 expect(within(panel.getAllByRole('listitem')[12]!).getByRole('button',{name:'前往山峰'})).toHaveFocus()
 fireEvent.change(panel.getByRole('searchbox',{name:'搜尋山峰'}),{target:{value:'山峰 25'}})
 expect(panel.getAllByRole('listitem')).toHaveLength(1)
 expect(panel.getByRole('heading',{name:'測試山峰 25'})).toBeInTheDocument()
 fireEvent.change(panel.getByRole('searchbox',{name:'搜尋山峰'}),{target:{value:''}})
 expect(panel.getAllByRole('listitem')).toHaveLength(12)
 expect(read).toHaveBeenCalledTimes(1)
})

it('clears the previous player’s eligibility on an account change and shows a failed refresh',async()=>{
 const otherPlayer={...directory,peaks:directory.peaks.map(peak=>({...peak,hasTicket:false}))}
 read.mockResolvedValueOnce(directory).mockResolvedValueOnce(otherPlayer).mockRejectedValueOnce(Error('抽寶服務暫時無法連線。'))
 render(<PeakDraws visit={vi.fn()}/>)
 expect(await screen.findByText('已取得本批抽選資格')).toBeInTheDocument()
 act(()=>account.store.setState({id:'black'}))
 expect(screen.queryByText('已取得本批抽選資格')).not.toBeInTheDocument()
 expect(await screen.findAllByText('本批尚未取得資格')).toHaveLength(2)
 expect(read).toHaveBeenLastCalledWith('black',expect.any(AbortSignal))
 fireEvent.click(screen.getByRole('button',{name:'更新進度'}))
 expect(await screen.findByRole('alert')).toHaveTextContent('下方為上次讀取的資料')
})

it('reveals a committed milestone on a live update and lets players see the saved award',async()=>{
 vi.spyOn(document,'hidden','get').mockReturnValue(false)
 read.mockResolvedValueOnce(directory).mockResolvedValueOnce(issued)
 render(<PeakDraws visit={vi.fn()}/>)
 expect(await screen.findByText('目前還沒有開獎紀錄。')).toBeInTheDocument()
 act(()=>watch.mock.calls[0]?.[2](false))
 expect(await screen.findByText(/從 2 張有效靈籤中揭曉結果/)).toBeInTheDocument()
 expect(screen.queryByText('潮音玉珮')).not.toBeInTheDocument()
 expect(screen.queryByRole('button',{name:'查看入籤名單與得主'})).not.toBeInTheDocument()
 fireEvent.click(screen.getByRole('button',{name:'直接看結果'}))
 expect(screen.getByText('潮音玉珮')).toBeInTheDocument()
 expect(screen.getByText('你已中選，寶物已送入你的拍賣庫存。')).toBeInTheDocument()
 expect(screen.getByRole('link',{name:'查看我的寶物'})).toHaveAttribute('href','#market/treasures/'+issued.recentDraws[0]!.awardItemId)
 fireEvent.click(screen.getByRole('button',{name:'查看開獎台'}))
 expect(screen.getByRole('region',{name:'開獎台'})).toHaveFocus()
 fireEvent.click(screen.getByRole('button',{name:'重播開獎'}))
 expect(screen.getByText(/揭曉結果/)).toBeInTheDocument()
 expect(read).toHaveBeenCalledTimes(2)
})

it('loads named participants only on demand and clears them when another player signs in',async()=>{
 read.mockResolvedValueOnce(issued).mockResolvedValueOnce({
  ...issued,recentDraws:issued.recentDraws.map(draw=>({...draw,canViewRoster:false,isWinner:false})),
 })
 roster.mockResolvedValueOnce({participants:[
  {name:'玄舟',isWinner:true,isViewer:false},{name:'青篁',isWinner:false,isViewer:true},
 ]})
 render(<PeakDraws visit={vi.fn()}/>)
 const open=await screen.findByRole('button',{name:'查看入籤名單與得主'})
 expect(roster).not.toHaveBeenCalled()
 fireEvent.click(open)
 expect((await screen.findByText('玄舟')).closest('li')).toHaveTextContent('中選得主')
 expect(screen.getByText('青篁').closest('li')).toHaveTextContent('你')
 fireEvent.click(screen.getByRole('button',{name:'收起入籤名單'}))
 fireEvent.click(open)
 expect(roster).toHaveBeenCalledTimes(1)
 act(()=>account.store.setState({id:'black'}))
 expect(await screen.findByText('寶物已發放給中選修士。')).toBeInTheDocument()
 expect(screen.queryByText('玄舟')).not.toBeInTheDocument()
 expect(screen.queryByRole('button',{name:'查看入籤名單與得主'})).not.toBeInTheDocument()
})

it('opens one mountain’s history and returns to the same mountain on the map',async()=>{
 const mountain={id:'near',name:'玉山東峰'}
 read.mockResolvedValueOnce({...issued,peaks:[directory.peaks[0]!]})
 const visit=vi.fn()
 render(<PeakDraws visit={visit} mountain={mountain}/>)
 expect(await screen.findByRole('heading',{level:1,name:mountain.name})).toBeInTheDocument()
 expect((await screen.findByRole('complementary',{name:'開獎紀錄'}))).toHaveFocus()
 expect(screen.queryByRole('searchbox',{name:'搜尋山峰'})).not.toBeInTheDocument()
 expect(read).toHaveBeenCalledWith('red',expect.any(AbortSignal),mountain.id)
 fireEvent.click(screen.getByRole('button',{name:/返回山峰地圖/}))
 expect(visit).toHaveBeenCalledWith(mountain.id)
})
