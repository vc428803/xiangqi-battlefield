export type Membership={name:string;role:'LEADER'|'ELDER'|'MEMBER'}
export const titles={LEADER:'宗主',ELDER:'長老',MEMBER:'宗門弟子'}
export function territoryAccess(id:string|null,member:Membership|null){
 if(!id)return '正式領地戰尚未開放 · 訪客可單機演練'
 return member?'正式領地戰尚未開放 · 可單機演練':'散修尚無宗門 · 可單機演練'
}
