"""Compose real browser captures for mobile and check the depth-overlap experiment."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np
import json

root=Path(__file__).resolve().parents[2]
out=root/'docs/ink'
temp=root/'.local-ai'
font=ImageFont.truetype('C:/Windows/Fonts/msjh.ttc',22)
def compare(name,panels,crop,size,columns):
    w,h=size
    result=Image.new('RGB',(w*columns,(h+36)*((len(panels)+columns-1)//columns)),'#203031')
    draw=ImageDraw.Draw(result)
    for i,(file,label) in enumerate(panels):
        x,y=(i%columns)*w,(i//columns)*(h+36)
        with Image.open(out/(file+'.jpg')) as im:
            result.paste(im.crop(crop).resize(size,Image.Resampling.LANCZOS),(x,y+36))
        draw.text((x+8,y+3),label,font=font,fill='#ead9b4')
    result.save(out/(name+'.jpg'),quality=94)

names=['A 正式 3D','B 第六版 3D','C 八向 2.5D']
for view,crop,size in [('full',(385,172,810,765),(300,418)),('face',(442,190,766,650),(260,369))]:
    compare(view,[(f'{view}-{m}-red-8-normal',name) for m,name in zip('ABC',names)],crop,size,3)
compare('factions',[('full-C-red-8-normal','紅方 · 朱紅古金'),('full-C-black-8-normal','黑方 · 青灰冷銀')],(385,172,810,765),(310,433),2)
for view in ('full','board'):
    files=sorted((temp/('ink-motion-'+view+'8')).glob('*.jpg'))
    assert len(files)==36
    frames=[]
    duration=[]
    for i,file in enumerate(files):
        with Image.open(file) as im:
            crop=(0,46,1200,800) if view=='board' else (365,130,835,775)
            frames.append(im.crop(crop).resize((760,478) if view=='board' else (400,548),Image.Resampling.LANCZOS))
        duration.append(round(1000*(files[i+1].stat().st_mtime-file.stat().st_mtime)) if i+1<len(files) else 250)
    frames[0].save(out/(view+'-motion.webp'),save_all=True,append_images=frames[1:],duration=duration,loop=0,quality=84)
# The middle torso lies above the plinth and below the moving face and hair.
# Compare independently rendered foreground and background to their combined depth result.
def pixels(key):
    return np.asarray(Image.open(temp/f'ink-depth-{key}.png').convert('RGB'),dtype=np.int16)[320:490,490:720]
front,back,both=(pixels(k) for k in ('red','black','both'))
distance=lambda a,b:np.max(abs(a-b),axis=2)
contrast=distance(front,back)>30
background=np.array([41,54,58])
opaque=contrast & (distance(front,background)>25) & (distance(back,background)>25)
holes=contrast & (distance(front,background)<5) & (distance(back,background)>25)
result={'foregroundPixels':int(opaque.sum()),'foregroundAgreement':float((distance(front,both)[opaque]<15).mean()),
        'transparentPixels':int(holes.sum()),'rearAgreement':float((distance(back,both)[holes]<15).mean())}
(out/'depth.json').write_text(json.dumps(result,indent=2))
print(result)
