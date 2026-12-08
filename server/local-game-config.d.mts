export const activationFile: string
export function gameSession(file?: string): string | null
export const unifiedWorldMode: string
export function worldMode(mode:string):boolean
export function incarnationLab(project?:string,withMarket?:boolean): {directory:string;root:string;record:string}
export function gameFeatureFlags(options:{mode:string;serve:boolean;ready:boolean;developmentPeak?:boolean}):Record<string,string>
