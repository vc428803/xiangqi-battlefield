import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import {labels,type PieceType} from '../../game/pieces'
import {practiceLesson} from './practiceLessons'
import {PracticeLesson} from './PracticeLesson'

afterEach(cleanup)

it('teaches a legal capture for each role in both factions using the match rules',()=>{
 for(const type of Object.keys(labels) as PieceType[]){
  for(const faction of ['red','black'] as const){
   const {actor,goal,targets,play,support}=practiceLesson(type,faction)
   expect(targets).toContainEqual(goal)
   const result=play(goal)
   expect(result.lastMove).toMatchObject({id:actor.id,to:goal,capture:'practice-opponent'})
   expect(result.match.pieces.find(piece=>piece.id===actor.id)?.position).toEqual(goal)
   if(support)expect(result.match.pieces).toContain(support)
  }
 }
})

it('shows the cannon screen and captures only the enemy at the selected destination',()=>{
 const cue=vi.fn()
 render(<PracticeLesson type="CANNON" faction="red" onCue={cue}/>)
 expect(screen.getByRole('heading',{name:'法修 · 炮'})).toBeVisible()
 expect(screen.getByLabelText('炮架 D8')).toBeVisible()
 expect(screen.queryByRole('button',{name:'移動到 E8'})).toBeNull()
 fireEvent.click(screen.getByRole('button',{name:'吃子 F8'}))
 expect(cue).toHaveBeenCalledExactlyOnceWith('capture')
 expect(screen.getByLabelText('炮架 D8')).toBeVisible()
 expect(screen.getByLabelText('炮 F8')).toBeVisible()
 expect(screen.getByRole('status')).toHaveTextContent('吃子完成 · B8 → F8')
 fireEvent.click(screen.getByRole('button',{name:'重設示範'}))
 fireEvent.click(screen.getByRole('button',{name:'移動到 C8'}))
 expect(cue).toHaveBeenLastCalledWith('move')
 expect(screen.getByRole('status')).toHaveTextContent('移動完成 · B8 → C8')
})
