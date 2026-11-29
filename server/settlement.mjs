// Both repositories persist the same authoritative decision and action in their own admission transaction.
export function resolveAction(rules,state,side,intent,now,timeoutLimit,duration){
 const next=rules.resolveTurn(state,side,intent,now,timeoutLimit,duration)
 const finished=rules.finished(next)
 const winner=next.timeoutLoser?(next.timeoutLoser==='red'?'black':'red'):next.match.result?.winner?.toLowerCase()
 return {next,finished,winner,reason:next.timeoutLoser?'timeout':next.match.result?.criterion??null,
  entry:{seq:next.actionSequence,side,kind:intent?.kind??'TIMEOUT',move:next.lastMove??null,result:null},
  events:[intent?'action.resolved':'turn.timeout',finished?'match.finished':'turn.started']}
}
