import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import {account,readSectDirectory} from '../../lib/supabase/account'
import World from './World'

vi.mock('./Atlas',()=>({Atlas:()=>null}))
vi.mock('../auth/AccountPanel',()=>({AccountPanel:()=>null}))
vi.mock('../../lib/supabase/account',async()=>{
 const {accountStore}=await import('../auth/account')
 return {account:accountStore(null),readSectDirectory:vi.fn()}
})
afterEach(()=>{cleanup();vi.clearAllMocks();vi.unstubAllGlobals()})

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
