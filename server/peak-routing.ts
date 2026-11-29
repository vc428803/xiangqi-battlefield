// Only the dedicated loopback development mode exposes the isolated adapter.
export function peakRouting(command:string,mode:string,isPreview=false):Record<string,{target:string;ws?:boolean;changeOrigin:false}>{
 if(command!=='serve'||isPreview||!['peak-acceptance','peak-records'].includes(mode))return {}
 const target='http://127.0.0.1:5176'
 const records={'^/pvp/records(?:\\?|$)':{target,changeOrigin:false as const}}
 if(mode==='peak-records')return records
 return {
  ...records,
  '^/peak-api/(status|enter|cancel)/[a-zA-Z0-9_-]{1,100}$':{target,changeOrigin:false},
  '^/peak/socket$':{target,ws:true,changeOrigin:false},
 }
}
