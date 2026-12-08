import {act,cleanup,render,screen,waitFor} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import MountainDrawSummary,{type MountainDrawCache} from './MountainDrawSummary'
import {readPeakDraws,type PeakDrawDirectory} from './useMarket'

vi.mock('./useMarket',()=>({readPeakDraws:vi.fn()}))
const read=vi.mocked(readPeakDraws)
const directory:PeakDrawDirectory={updatedAt:'2026-12-07T00:00:00Z',recentDraws:[],peaks:[
 {id:'osm-123',name:'玉山東峰',progress:97,target:100,remaining:3,hasTicket:true,waitingDraw:0,waitingAward:0},
]}

afterEach(()=>{cleanup();read.mockReset();vi.restoreAllMocks();vi.useRealTimers()})

it('reuses a fresh selected-mountain summary and links by mountain ID',async()=>{
 vi.spyOn(document,'hidden','get').mockReturnValue(false)
 vi.useFakeTimers()
 read.mockResolvedValueOnce(directory)
 const cache:MountainDrawCache=new Map()
 const first=render(<MountainDrawSummary mountain="osm-123" player="player-one" cache={cache}/>)
 await act(()=>vi.advanceTimersByTimeAsync(250))
 expect(screen.getByText('再 3 場開獎')).toBeInTheDocument()
 expect(screen.getByText('本批已持籤')).toBeInTheDocument()
 expect(screen.getByRole('link',{name:'查看開獎紀錄'})).toHaveAttribute('href','#peak-draws/osm-123')
 expect(read).toHaveBeenCalledWith('player-one',expect.any(AbortSignal),'osm-123')
 first.unmount()
 render(<MountainDrawSummary mountain="osm-123" player="player-one" cache={cache}/>)
 await act(()=>vi.advanceTimersByTimeAsync(250))
 expect(screen.getByText('再 3 場開獎')).toBeInTheDocument()
 expect(read).toHaveBeenCalledTimes(1)
})

it('aborts a superseded selection and omits private progress for guests',async()=>{
 vi.spyOn(document,'hidden','get').mockReturnValue(false)
 read.mockImplementationOnce(()=>new Promise(()=>{}))
 const mounted=render(<MountainDrawSummary mountain="osm-123" player="player-one" cache={new Map()}/>)
 await waitFor(()=>expect(read).toHaveBeenCalledTimes(1))
 const signal=read.mock.calls[0]?.[1]
 mounted.unmount()
 expect(signal?.aborted).toBe(true)
 render(<MountainDrawSummary mountain="osm-456" player={null} cache={new Map()}/>)
 expect(screen.getByText('登入後查看進度與持籤狀態。')).toBeInTheDocument()
 expect(screen.queryByRole('link',{name:'查看開獎紀錄'})).not.toBeInTheDocument()
})
