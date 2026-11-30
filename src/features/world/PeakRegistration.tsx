import {PeakPool, type PeakPoolProps} from './PeakPool'

export function PeakRegistration(props:PeakPoolProps){
 if(import.meta.env.VITE_PEAK_REGISTRATION!=='enabled')return <><p>個人資源戰 · 報名尚未開放</p>{props.renderDetails?.()}</>
 return <PeakPool key={props.mountainId} {...props}/>
}
