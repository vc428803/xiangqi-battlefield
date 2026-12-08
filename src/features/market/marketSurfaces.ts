import {CanvasTexture,SRGBColorSpace} from 'three'

// Small local material maps shared by all stone tiles and all market beams.
export function marketSurface(kind:'stone'|'wood'){
 const canvas=document.createElement('canvas')
 const size=128
 canvas.width=size
 canvas.height=size
 const brush=canvas.getContext('2d')!
 const image=brush.createImageData(size,size)
 let seed=kind==='wood'?941:605
 for(let y=0;y<size;y++){
  for(let x=0;x<size;x++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   const grain=(seed>>>24)/255
   const light=kind==='wood'
    ?224+20*Math.sin(y*.52+Math.sin(x*.052)*.72)+5*Math.cos(y*1.33+x*.021)+(grain-.5)*16
    :229+10*Math.sin(x*.11+Math.cos(y*.062)*1.8)+8*Math.cos((x+y)*.07)+(grain-.5)*23
   const i=(y*size+x)*4
   image.data[i]=light
   image.data[i+1]=light-(kind==='wood'?7:1)
   image.data[i+2]=light-(kind==='wood'?15:0)
   image.data[i+3]=255
  }
 }
 brush.putImageData(image,0,0)
 if(kind==='stone'){
  brush.strokeStyle='#9fa5a592'
  brush.lineWidth=.65
  brush.beginPath()
  brush.moveTo(8,88)
  brush.bezierCurveTo(36,65,58,81,73,58)
  brush.lineTo(95,43)
  brush.stroke()
 }
 const texture=new CanvasTexture(canvas)
 texture.colorSpace=SRGBColorSpace
 texture.anisotropy=2
 return texture
}
