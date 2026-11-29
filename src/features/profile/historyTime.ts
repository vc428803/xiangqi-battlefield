let formatter:Intl.DateTimeFormat|undefined

export function formatHistoryTime(value:number|string|null){
 if(value===null)return '未留存'
 const date=new Date(value)
 if(!Number.isFinite(date.getTime()))return '未留存'
 formatter??=new Intl.DateTimeFormat('zh-TW',{
  year:'numeric',month:'numeric',day:'numeric',
  hour:'numeric',minute:'numeric',second:'numeric',hour12:false,
 })
 return formatter.format(date)
}
