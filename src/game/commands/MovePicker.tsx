import {useState} from 'react'
import {positions} from '../board'
import {movementError} from './movement'
import {riverMessage} from '../terrain/strategy'
import {useGameStore} from '../../store/gameStore'
import type {Unit} from './unitStats'

export function MovePicker({piece}:{piece:Unit}){
  const {match,plan}=useGameStore()
  const [message,setMessage]=useState('')
  const options=positions.map(to=>({to,error:movementError(match.pieces,piece,to)})).filter(o=>!o.error || o.error===riverMessage)
  return <label>目的地 <select aria-label="目的地" value="" onChange={e=>{
    const option=options[Number(e.target.value)]
    if(!option) return
    setMessage(option.error??'')
    if(!option.error) plan(piece.id,option.to)
  }}><option value="">選擇交叉點</option>{options.map(({to,error},i)=><option value={i} key={i}>({to.column}, {to.row}){error?' · 河界封鎖':''}</option>)}</select>
    {message && <small role="status">{message}</small>}</label>
}
