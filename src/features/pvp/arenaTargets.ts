import type {Position} from '../../game/board'
export const squareName=({column,row}:Position)=>String.fromCharCode(65+column)+(row+1)
