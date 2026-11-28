import type {Piece} from '../pieces'
import {classes} from './classes'
const symbols={GENERAL:'日',ADVISOR:'陣',ELEPHANT:'山',CHARIOT:'劍',HORSE:'風',CANNON:'雷',SOLDIER:'行'}
export function drawPlaque(ctx:CanvasRenderingContext2D,piece:Pick<Piece,'type'|'faction'>){
    ctx.fillStyle=piece.faction==='red'?'#70292f':'#243540';ctx.fillRect(0,0,320,100)
    ctx.strokeStyle=piece.faction==='red'?'#f0ca7b':'#c8e4e0';ctx.lineWidth=5;ctx.strokeRect(4,4,312,92)
    ctx.fillStyle=ctx.strokeStyle;ctx.font='bold 64px serif';ctx.textBaseline='middle';ctx.textAlign='center'
    ctx.fillText(classes[piece.type][1],177,52);ctx.font='32px serif';ctx.fillText(symbols[piece.type],29,53)
}
