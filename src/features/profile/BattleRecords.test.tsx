
import {afterEach,expect,it,vi} from 'vitest'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {BattleRecords} from './BattleRecords'
vi.mock('../../lib/supabase/account',()=>({arenaAccessToken:()=>Promise.resolve('test-session')}))
afterEach(()=>{cleanup();vi.unstubAllGlobals()})
it('shows only the two personal histories, totals, and actual results',async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({
  summary:{count:1,wins:0,losses:0,draws:1,rate:0},
  page:[{key:'private:1',ended:10,started:null,opponent:null,mountain:null,outcome:'D',plies:8,reason:'repetition'}],next:null
 })).mockResolvedValueOnce(new Response('',{status:503}))
 vi.stubGlobal('fetch',fetcher)
 render(<BattleRecords/>)
 expect(screen.getAllByRole('option').map(o=>o.textContent)).toEqual(['山峰對決','私人好友對決'])
 expect(screen.getAllByRole('combobox')).toHaveLength(1)
 expect(await screen.findByText('0%')).toBeVisible()
 expect(screen.getByText(/對手名稱未留存/)).toBeVisible()
 fireEvent.change(screen.getByLabelText('對戰分類'),{target:{value:'peak'}})
 expect(await screen.findByRole('alert')).toHaveTextContent('無法讀取')
 expect(screen.queryByText(/對手名稱未留存/)).toBeNull()
 expect(fetcher.mock.calls[1]?.[0]).toBe('/pvp/records?mode=peak')
})
it('shows a dash and no invented matches for an empty category',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({summary:{count:0,wins:0,losses:0,draws:0,rate:null},page:[],next:null})))
 render(<BattleRecords/>)
 expect(await screen.findByText('此分類尚無有效完成對局。')).toBeVisible()
 expect(screen.getByText('—')).toBeVisible()
})
