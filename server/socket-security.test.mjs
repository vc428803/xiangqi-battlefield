import {expect,it} from 'vitest'
import {acceptsGameOrigin,playerErrorMessage} from './socket.mjs'

it('admits same-origin game browsers and loopback test clients before separate player authentication',()=>{
 const socket={localAddress:'127.0.0.1'}
 expect(acceptsGameOrigin({host:'localhost:5173',origin:'http://localhost:5173'},socket)).toBe(true)
 expect(acceptsGameOrigin({host:'127.0.0.1:8191'},socket)).toBe(true)
 expect(acceptsGameOrigin({host:'[::1]:5173',origin:'https://[::1]:5173'},{localAddress:'::1',encrypted:true})).toBe(true)
 expect(acceptsGameOrigin({host:'localhost:5173',origin:'http://localhost:5174'},socket)).toBe(false)
 expect(acceptsGameOrigin({host:'localhost:5173',origin:'null'},socket)).toBe(false)
 expect(acceptsGameOrigin({host:'unrelated.example',origin:'http://unrelated.example'},socket)).toBe(false)
})
it('keeps chess feedback public and unexpected errors private',()=>{
 expect(playerErrorMessage(Error('不合法的象棋著法'))).toBe('不合法的象棋著法')
 expect(playerErrorMessage(Error('internal fixture detail'))).toBe('請求未完成')
})
