import {Component,lazy,Suspense,type CSSProperties,type ReactNode} from 'react'
import type {Motif} from './useMarket'
import {paperLimit} from './marketThrow'

const glyphs={jade:'珮',pearl:'珠',seal:'印'}
const MarketThrowScene=lazy(()=>import('./MarketThrowScene'))

export class SceneBoundary extends Component<{fallback:ReactNode;children:ReactNode},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?this.props.fallback:this.props.children}
}

export function Treasure({motif}:{motif:Motif}){
 return <span aria-hidden="true" className={'market-treasure '+motif}>{glyphs[motif]}</span>
}

function paperPosition(seq:number){
 const col=(seq-1)%6
 const row=Math.floor((seq-1)%24/6)
 return {
  '--paper-x':(11+col*12+(seq*13)%7)+'%',
  '--paper-y':(13+row*18+(seq*17)%9)+'%',
  '--paper-rotate':((seq*47)%75-37)+'deg',
 } as CSSProperties
}

function BasketFallback({motif,bidCount}:{motif:Motif;bidCount:number}){
 const papers=Array.from({length:Math.min(paperLimit,bidCount)},(_,i)=>Math.max(0,bidCount-paperLimit)+i+1)
 return <div className="market-floor">
  <div className="market-lot">
   <div className="market-crate market-crate-red">
    <div className="market-crate-inner"><Treasure motif={motif}/></div>
   </div>
  </div>
  <div className="market-lot">
   <div className="market-crate market-crate-blue" data-paper-count={papers.length} aria-hidden="true">
    <div className="market-crate-inner">
     {papers.map(seq=><i key={seq} className="market-paper" style={paperPosition(seq)}/>)}
    </div>
   </div>
  </div>
 </div>
}

export function MarketBaskets({motif,bidCount,reduced,revealing}:{
 motif:Motif;bidCount:number;reduced:boolean;revealing:boolean
}){
 const fallback=<BasketFallback motif={motif} bidCount={bidCount}/>
 return <figure className="market-baskets">
  <div className="market-stage" aria-hidden="true">
   <SceneBoundary fallback={fallback}>
    <Suspense fallback={fallback}>
     <MarketThrowScene motif={motif} confirmed={bidCount} reduced={reduced} fallback={fallback}/>
    </Suspense>
   </SceneBoundary>
   {revealing&&<span className="market-settlement-light"/>}
  </div>
  <figcaption><span>寶物籃</span><span>投標籃 · {bidCount.toLocaleString('zh-TW')} 張</span></figcaption>
 </figure>
}
