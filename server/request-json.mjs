export async function readJsonBody(req,maxBytes=512){
 if(!/^application\/json(?:\s*;.*)?$/i.test(req.headers['content-type']??''))throw Error('input')
 const length=Number(req.headers['content-length'])
 if(!Number.isSafeInteger(length)||length<2||length>maxBytes||req.headers['transfer-encoding'])throw Error('input')
 const chunks=[]
 let size=0
 const deadline=setTimeout(()=>req.destroy(),3000)
 try{
  for await(const chunk of req){
   size+=chunk.length
   if(size>length)throw Error('input')
   chunks.push(chunk)
  }
 }finally{clearTimeout(deadline)}
 try{
  const value=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if(value&&typeof value==='object'&&!Array.isArray(value))return value
 }catch{ /* Use the same input error for malformed JSON. */ }
 throw Error('input')
}
