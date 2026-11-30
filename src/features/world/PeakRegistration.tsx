import {PeakPool} from './PeakPool'

export function PeakRegistration(props:{mountainId:string;ready:boolean;playerId?:string}){
 if(import.meta.env.VITE_PEAK_REGISTRATION!=='enabled')return <p>個人資源戰 · 報名尚未開放</p>
 return <PeakPool key={props.mountainId} {...props}/>
}
