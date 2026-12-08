import {createReadStream} from 'node:fs'
import {readdir,stat} from 'node:fs/promises'
import {extname,join} from 'node:path'
import {pipeline} from 'node:stream'

const mime={
 '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
 '.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml',
 '.glb':'model/gltf-binary','.i16':'application/octet-stream','.bits':'application/octet-stream',
}

export async function cloudStatic(root){
 const files=new Map()
 async function visit(directory,route){
  for(const item of await readdir(directory,{withFileTypes:true})){
   const file=join(directory,item.name),url=route+'/'+item.name
   if(item.isDirectory())await visit(file,url)
   else if(item.isFile()&&Object.hasOwn(mime,extname(item.name)))files.set(url,{file,size:(await stat(file)).size})
  }
 }
 await visit(root,'')
 if(!files.has('/index.html'))throw Error('Build the web client before starting the host')
 return (req,res)=>{
  const path=req.url?.split('?',1)[0]
  const url=path==='/'||path==='/auth/callback'?'/index.html':path
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{Allow:'GET, HEAD'}).end();return}
  const entry=files.get(url)
  if(!entry){res.writeHead(404,{'Cache-Control':'no-store'}).end();return}
  const cache=url==='/index.html'?'no-store':url.startsWith('/assets/')?'public, max-age=31536000, immutable':'public, no-cache'
  res.writeHead(200,{'Content-Type':mime[extname(url)],'Content-Length':entry.size,'Cache-Control':cache})
  if(req.method==='HEAD'){res.end();return}
  pipeline(createReadStream(entry.file),res,()=>{})
 }
}
