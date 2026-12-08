import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react'
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {account} from '../../lib/supabase/account'
import WorldRoster from './WorldRoster'
import type {WorldCharacter,WorldLife,WorldSession} from './worldSession'

vi.mock('../../lib/supabase/account',async()=>{
 const {createStore}=await import('zustand/vanilla')
 return {account:{store:createStore(()=>({id:null,incarnation:null}))},arenaAccessToken:()=>Promise.resolve('fixture-token')}
})

const starting='2026-11-17T00:00:00Z'
const deadline='2026-12-17T00:00:00Z'
const person:WorldCharacter={number:1,id:'one',name:'沈雲舟',gender:'男',appearance:'peak',background:'自中央山脈南下。',
 birthplace:'南湖大山',location:'中橫',realm:null,createdAt:starting,status:'inhabited'}
const other:WorldCharacter={...person,number:2,id:'two',name:'陸清溪',status:'vacant'}
const current:WorldLife={generation:2,startedAt:starting,endedAt:null,endReason:null,stats:{
 wins:2,losses:1,draws:0,peakMatches:2,recent:[{mode:'peak',mountain:'南湖大山',ended:starting,outcome:'W',reason:'general-captured'}],
}}
const first:WorldLife={...current,generation:1,endedAt:starting,endReason:'inactive'}
const host:WorldSession={status:'inhabiting',character:person,life:current,reveal:false,incarnationId:'life-2',membership:null,
 expiresAt:deadline,lastActiveAt:starting,serverTime:'2026-12-07T00:00:00Z',condition:'unstable'}

const request=vi.fn((input:string)=>{
 const url=new URL(input,'http://localhost')
 switch(url.pathname){
 case '/world-api/lease':return Promise.resolve(Response.json({lease:host}))
 case '/world-api/population':return Promise.resolve(Response.json({total:5000,inhabited:1,vacant:4999,reserved:0,ending:0,incarnations:2,waiting:0}))
 case '/world-api/roster':{
  const query=url.searchParams.get('q')
  if(query==='00002')return Promise.resolve(Response.json({characters:[other],next:null}))
  if(url.searchParams.get('after')==='1')return Promise.resolve(Response.json({characters:[other],next:null}))
  return Promise.resolve(Response.json({characters:[person],next:1}))
 }
 case '/world-api/character/00001':
  return Promise.resolve(Response.json({character:person,count:2,lives:url.searchParams.has('before')?[first]:[current]}))
 case '/world-api/character/00002':return Promise.resolve(Response.json({character:other,count:0,lives:[]}))
 default:return Promise.resolve(new Response(null,{status:404}))
 }
})

beforeEach(()=>{
 account.store.setState({id:'player',incarnation:host})
 request.mockClear()
 vi.stubGlobal('fetch',request)
 vi.spyOn(document,'hidden','get').mockReturnValue(false)
 vi.spyOn(navigator,'onLine','get').mockReturnValue(true)
})
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals()})

it('opens on my host with the verified deadline and follows the generation cursor',async()=>{
 render(<WorldRoster/>)
 expect(screen.getByRole('heading',{name:'沈雲舟'})).toBeVisible()
 expect(screen.getByRole('region',{name:'寄宿期限'}).querySelector('time')).toHaveAttribute('datetime',deadline)
 expect(screen.getByText('寄宿不穩定')).toBeVisible()
 expect(await screen.findByRole('heading',{name:'第 2 世'})).toBeVisible()
 expect(screen.getByText(/象棋戰績 · 2 勝 1 負 0 和/)).toBeVisible()
 fireEvent.click(screen.getByRole('button',{name:'較早寄宿'}))
 expect(await screen.findByText('離任原因 · 寄宿期限屆滿')).toBeVisible()
 fireEvent.click(screen.getByRole('button',{name:'回到最新'}))
 expect(await screen.findByRole('heading',{name:'第 2 世'})).toBeVisible()
 expect(request.mock.calls.map(([input])=>input)).toContain('/world-api/character/00001?before=2')
})

it('keeps public character history and the private lease separate while preserving search',async()=>{
 const page=render(<WorldRoster number="00002"/>)
 expect(await screen.findByRole('heading',{name:'陸清溪'})).toBeVisible()
 expect(screen.queryByRole('region',{name:'寄宿期限'})).toBeNull()
 expect(request.mock.calls.map(([input])=>input)).not.toContain('/world-api/lease')
 expect(screen.getByRole('link',{name:'回到我的宿主'})).toHaveAttribute('href','#world-roster/00001')
 const directory=screen.getByRole('region',{name:'世界角色'})
 fireEvent.change(within(directory).getByLabelText('姓名或五位編號'),{target:{value:'00002'}})
 fireEvent.click(within(directory).getByRole('button',{name:'搜尋'}))
 expect(await within(directory).findByRole('link',{name:'陸清溪，角色編號 00002'})).toHaveAttribute('aria-current','page')
 page.rerender(<WorldRoster number="00001"/>)
 await waitFor(()=>expect(within(directory).getByLabelText('姓名或五位編號')).toHaveValue('00002'))
 expect(screen.getByRole('region',{name:'寄宿期限'})).toBeVisible()
})

it('keeps the public roster available to guests with cursor pagination',async()=>{
 account.store.setState({id:null,incarnation:null})
 render(<WorldRoster/>)
 const directory=screen.getByRole('region',{name:'世界角色'})
 expect(await within(directory).findByRole('link',{name:'沈雲舟，角色編號 00001'})).toBeVisible()
 fireEvent.click(within(directory).getByRole('button',{name:'下一頁'}))
 expect(await within(directory).findByRole('link',{name:'陸清溪，角色編號 00002'})).toBeVisible()
 expect(within(directory).getByText('第 2 頁')).toBeVisible()
 expect(await screen.findByText('5,000')).toBeVisible()
 expect(screen.queryByRole('region',{name:'寄宿期限'})).toBeNull()
})
