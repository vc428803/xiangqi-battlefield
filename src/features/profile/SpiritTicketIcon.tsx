import ticket from './spirit-ticket-voucher.webp'

export function SpiritTicketIcon({size=24}:{size?:number}){
 return <img className="spirit-ticket-icon" src={ticket} alt="" width={size} height={Math.round(size*2/3)} decoding="async"/>
}
