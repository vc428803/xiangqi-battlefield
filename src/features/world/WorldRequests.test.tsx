import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import {account,readSectDirectory,type PublicSect} from '../../lib/supabase/account'
import {mountains} from './catalog'
import World from './World'

vi.mock('./Atlas',()=>({Atlas:()=>null}))
vi.mock('../auth/AccountPanel',()=>({AccountPanel:()=>null}))
vi.mock('../../lib/supabase/account',async()=>{
 const {accountStore}=await import('../auth/account')
 return {account:accountStore(null),readSectDirectory:vi.fn()}
})
afterEach(()=>{cleanup();vi.clearAllMocks();vi.unstubAllGlobals();vi.unstubAllEnvs()})

it('reads the public directory once during session restoration and refreshes on a settled account change',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(null,{status:503})))
 vi.mocked(readSectDirectory).mockResolvedValue([])
 account.store.setState({id:null,phase:'loading',membership:null})
 render(<World initial={null} battle={()=>{}}/>)
 act(()=>account.store.setState({id:'player-a'}))
 const membership={name:'太玄劍宗',role:'MEMBER' as const}
 act(()=>account.store.setState({phase:'ready',membership}))
 await waitFor(()=>expect(readSectDirectory).toHaveBeenCalledTimes(1))
 act(()=>account.store.setState({membership:{...membership}}))
 fireEvent.change(screen.getByRole('textbox',{name:'搜尋山峰'}),{target:{value:'玉山'}})
 expect(readSectDirectory).toHaveBeenCalledTimes(1)
 act(()=>account.store.setState({id:'player-b',phase:'loading',membership:null}))
 act(()=>account.store.setState({phase:'ready',membership:{...membership,name:'靈霧宗'}}))
 await waitFor(()=>expect(readSectDirectory).toHaveBeenCalledTimes(2))
 act(()=>account.store.setState({id:null,phase:'guest',membership:null}))
 await waitFor(()=>expect(readSectDirectory).toHaveBeenCalledTimes(3))
})

it('offers registration only for a confirmed resource peak and never for permanent headquarters',async()=>{
 const main=mountains.find(m=>m.name==='玉山主峰')!
 const east=mountains.find(m=>m.name==='玉山東峰')!
 const sect:PublicSect={id:'sect',name:'太玄劍宗',emblem:'劍',faction_color:'#edbf72',mountain_id:main.id,mountain_name:main.name,elevation_meters:main.elevationMeters,member_count:2}
 let resolve!: (rows:PublicSect[])=>void
 vi.mocked(readSectDirectory).mockReturnValue(new Promise(done=>{resolve=done}))
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(null,{status:503})))
 vi.stubEnv('VITE_PEAK_REGISTRATION','')
 account.store.setState({id:null,phase:'guest',membership:null})
 const practice=vi.fn()
 render(<World initial={main} battle={practice}/>)
 expect(screen.getByRole('status')).toHaveTextContent('載入宗門情報中')
 expect(screen.queryByText(/報名尚未開放/)).not.toBeInTheDocument()
 await act(()=>Promise.resolve().then(()=>resolve([sect])))
 expect(screen.getByRole('region',{name:'永久宗門山門'})).toHaveTextContent('不可佔領')
 fireEvent.click(screen.getByText('查看宗門'))
 expect(screen.getByText('2 人')).toBeVisible()
 expect(screen.queryByText(/報名尚未開放/)).not.toBeInTheDocument()
 fireEvent.change(screen.getByRole('textbox',{name:'搜尋山峰'}),{target:{value:east.name}})
 fireEvent.click(screen.getByRole('button',{name:/玉山東峰.*3869/}))
 expect(screen.getByRole('article',{name:east.name})).toHaveTextContent('報名尚未開放')
 expect(screen.queryByRole('region',{name:'永久宗門山門'})).not.toBeInTheDocument()
 fireEvent.click(screen.getByText('地理詳情'))
 expect(screen.getByText('山峰位置')).toBeVisible()
 const card=screen.getByRole('article',{name:east.name})
 fireEvent.click(card.querySelector('button.challenge')!)
 expect(practice).toHaveBeenCalledWith(east)
 expect(readSectDirectory).toHaveBeenCalledTimes(1)
})

it('keeps search keyboard navigation, Chinese composition and clearing usable',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(null,{status:503})))
 vi.mocked(readSectDirectory).mockResolvedValue([])
 account.store.setState({id:null,phase:'guest',membership:null})
 render(<World initial={null} battle={()=>{}}/>)
 await act(()=>Promise.resolve())
 const input=screen.getByRole('textbox',{name:'搜尋山峰'})
 fireEvent.change(input,{target:{value:'玉山'}})
 const first=screen.getAllByRole('button',{name:/玉山.* m/})[0]!
 fireEvent.keyDown(input,{key:'ArrowDown'})
 expect(first).toHaveFocus()
 fireEvent.keyDown(first,{key:'Escape'})
 expect(input).toHaveValue('')
 expect(input).toHaveFocus()
 fireEvent.change(input,{target:{value:'玉山東峰'}})
 fireEvent.keyDown(input,{key:'Enter',isComposing:true})
 expect(screen.queryByRole('article',{name:'玉山東峰'})).not.toBeInTheDocument()
 fireEvent.keyDown(input,{key:'Enter'})
 expect(screen.getByRole('article',{name:'玉山東峰'})).toBeInTheDocument()
 fireEvent.change(input,{target:{value:'沒有這座山峰'}})
 expect(screen.getByText('找不到符合的山峰')).toBeVisible()
 fireEvent.click(screen.getByRole('button',{name:'清除山峰搜尋'}))
 expect(screen.queryByText('找不到符合的山峰')).not.toBeInTheDocument()
})
