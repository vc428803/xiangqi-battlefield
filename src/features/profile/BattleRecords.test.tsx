import {afterEach,expect,it,vi} from 'vitest'
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react'
import {BattleRecords} from './BattleRecords'
vi.mock('../../lib/supabase/account',()=>({arenaAccessToken:()=>Promise.resolve('test-session')}))
afterEach(()=>{cleanup();vi.unstubAllGlobals()})

it('shows the actual sample and separates an unavailable source from an empty history',async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({
  summary:{count:1,wins:0,losses:0,draws:1,rate:0,streak:0,best:0,windows:[{limit:10,count:1,rate:0}],recent:['D'],trend:[{games:1,rate:0}]},
  page:[{key:'private:1',ended:10,started:null,opponent:null,mountain:null,outcome:'D',plies:8,reason:'repetition'}],
  next:null,partial:true,
 })).mockResolvedValueOnce(new Response('',{status:503}))
 vi.stubGlobal('fetch',fetcher)
 render(<BattleRecords/>)
 expect(await screen.findByText(/實際 1 場/)).toBeVisible()
 expect(screen.getByText(/僅統計私人好友切磋/)).toBeVisible()
 expect(screen.getByText(/對手名稱未留存/)).toBeVisible()
 expect(screen.getByRole('img',{name:/最新勝率 0%/})).toBeVisible()
 fireEvent.change(screen.getByLabelText('對戰分類'),{target:{value:'peak'}})
 expect(await screen.findByRole('alert')).toHaveTextContent('無法讀取')
 expect(screen.queryByText(/對手名稱未留存/)).toBeNull()
 await waitFor(()=>expect(fetcher).toHaveBeenCalledTimes(2))
 expect(fetcher.mock.calls[1]?.[0]).toContain('mode=peak')
})
