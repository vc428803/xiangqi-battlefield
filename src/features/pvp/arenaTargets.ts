import type {Position} from '../../game/board'
import type {PieceType} from '../../game/pieces'

export const squareName=({column,row}:Position)=>String.fromCharCode(65+column)+(row+1)

export const movementHint:Record<PieceType,string>={
 GENERAL:'九宮內直走一格', ADVISOR:'九宮內斜走一格',
 ELEPHANT:'斜走兩格，象眼須空，不可過河', HORSE:'走日字，馬腿須空',
 CHARIOT:'沿直線走，途中須空', CANNON:'沿直線走，吃子須恰隔一子',
 SOLDIER:'向前一格，過河後亦可橫走一格',
}
