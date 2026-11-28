"""Pack original ImageGen turnaround views with a common sole, scale and transparent gutter."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw

out=Path(__file__).resolve().parents[2]/'fixtures/ink'
def pack(path,name):
    sheet=Image.open(path).convert('RGBA')
    w,h=sheet.size
    # Hand-drawn keep-out regions around exposed hands; colour thresholds alone
    # can confuse shadowed fingers with the red sleeve lining. Coordinates refer
    # to the original generated sheets before normalization.
    regions={
        'cardinal':[(248,113,298,194),(404,272,445,335),(834,108,875,183),(909,276,956,346),
                    (991,716,1051,798)],
        'diagonal':[(237,103,285,183),(348,254,400,322),(839,105,883,176),(796,266,843,314),
                    (384,700,427,790),(983,734,1024,815),(1026,879,1069,936)]}
    hold=Image.new('L',sheet.size)
    draw=ImageDraw.Draw(hold)
    for left,top,right,bottom in regions[name]:
        draw.ellipse((left*w/1254,top*h/1254,right*w/1254,bottom*h/1254),fill=255)
    frames=[]
    for i in range(4):
        x,y=i%2*w//2,i//2*h//2
        cell=sheet.crop((x,y,x+w//2,y+h//2))
        alpha=cell.getchannel('A').point(lambda v: v if v>=16 else 0)
        cell.putalpha(alpha)
        box=alpha.getbbox()
        frames.append((cell.crop(box),hold.crop((x,y,x+w//2,y+h//2)).crop(box)))
    for faction in ('red','black'):
        atlas=Image.new('RGBA',(800,1280))
        for i,(im,keep) in enumerate(frames):
            im=im.resize((round(im.width*608/im.height),608),Image.Resampling.LANCZOS)
            if faction=='black':
                a=np.array(im); rgb=a[:,:,:3].astype(float)/255
                r,g,b=rgb.transpose(2,0,1)
                # Red woven cloth is more chromatic than skin. Exclude the face entirely.
                y,x=np.indices(r.shape); u=x/im.width; v=y/im.height
                skin=(v<.20)&(u>.24)&(u<.79)
                skin|=(r>g*1.10)&(g>b*1.18)&(r-g<.23)&(v<.55)
                mask=np.clip((r-g-.105)*12,0,1)*np.clip((b/g.clip(.001)-.55)*5,0,1)
                skin|=np.array(keep.resize(im.size))>12
                mask[skin]=0
                lum=.24*r+.62*g+.14*b
                dye=np.stack((lum*.56,lum*.79,lum*.96),axis=-1)
                gold=np.clip((g-b-.12)*12,0,1)*np.clip((g/r.clip(.001)-.61)*9,0,1)
                gold[skin]=0
                silver=np.stack((lum*.94,lum*1.01,lum*1.05),axis=-1)
                rgb=rgb*(1-mask[:,:,None])+dye*mask[:,:,None]
                rgb=rgb*(1-gold[:,:,None])+silver*gold[:,:,None]
                a[:,:,:3]=np.clip(rgb*255,0,255).astype('uint8');im=Image.fromarray(a)
            atlas.paste(im,(i%2*400+(400-im.width)//2,i//2*640+624-im.height))
        atlas.save(out/f'{name}-{faction}.webp',lossless=True,method=6)
if __name__=='__main__':pack(sys.argv[1],sys.argv[2])
