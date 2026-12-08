import {useState,type ReactNode} from 'react'
import '../../panel-frame.css'
import './arena-lobby.css'

export function PrivateRoomActions({send,connected}:{send:(data:object)=>void;connected:boolean}){
  const [code,setCode]=useState('')
  const valid=connected&&/^[0-9a-f]{16}$/.test(code)
  return <div className="room-actions">
    <h2>邀好友入局</h2><p>建立房間後，把房號交給對手。</p>
    <button className="room-create" disabled={!connected} onClick={()=>send({type:'create'})}>建立房間</button>
    <hr/><h2>加入好友房間</h2>
    <form onSubmit={event=>{event.preventDefault();if(valid)send({type:'join',code})}}>
      <label>房號<input name="roomCode" value={code} placeholder="輸入 16 碼房號" autoCapitalize="none" autoComplete="off" spellCheck={false}
        onChange={event=>setCode(event.target.value.trim().toLowerCase())}/></label>
      <button type="submit" disabled={!valid}>加入房間</button>
    </form>
    <button className="room-quick" disabled={!connected} onClick={()=>send({type:'quick'})}>快速配對</button>
  </div>
}

export function PrivateLobby({children,status}:{children:ReactNode;status:string}){
  return <div className="lobby-center"><div className="lobby-card jade-frame">
    <div className="lobby-intro"><div><h2>私人好友對決</h2><p>勝負計入私人戰績，切磋不發放靈石。</p></div></div>
    <div className="lobby-paper">{children}<p className="lobby-status" role="status">{status}</p></div>
  </div></div>
}
