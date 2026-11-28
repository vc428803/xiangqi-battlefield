"""Make mobile review sheets strictly from completed local Blender renders."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT=Path(__file__).resolve().parents[3]
SHOTS=ROOT/'docs/art03'
BASE=ROOT/'.local-ai/hunyuan/output/comparison'
FONT=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',22)

def tile(canvas, path, x,y,w,h):
    with Image.open(path) as image:
        panel=ImageOps.contain(image,(w,h),Image.Resampling.LANCZOS)
        canvas.paste(panel,(x+(w-panel.width)//2,y+(h-panel.height)//2))

def contact(name,views,cols=3):
    w,h=360,425
    out=Image.new('RGB',(w*cols,(h+42)*((len(views)+cols-1)//cols)),'#1c2326')
    draw=ImageDraw.Draw(out)
    for i,(label,view) in enumerate(views):
        x,y=(i%cols)*w,(i//cols)*(h+42)
        tile(out,SHOTS/(view+'.jpg'),x,y,w-4,h)
        draw.text((x+10,y+h+5),label,font=FONT,fill='#dfdfd4')
    out.save(SHOTS/name,quality=92)

def comparison():
    labels=('I   Art01','II   Art01.1','III   TripoSR','IV   Hunyuan','V   Hybrid')
    shots=('front','side','back','face')
    w,h=260,304
    out=Image.new('RGB',(w*5,h*4+42),'#1c2326')
    draw=ImageDraw.Draw(out)
    for i,key in enumerate('ABCDE'):
        draw.text((i*w+8,7),labels[i],font=FONT,fill='#dfdfd4')
        for j,view in enumerate(shots):
            path=SHOTS/('clay-'+view+'.jpg') if key=='E' else BASE/key/(view+'.jpg')
            if path.is_file():tile(out,path,i*w,42+j*h,w-2,h-2)
            elif key=='D':
                if j==0:draw.text((i*w+27,174),'No generated mesh',font=FONT,fill='#acaaa0')
            else:raise FileNotFoundError(path)
    out.save(SHOTS/'clay-comparison.jpg',quality=93)

if __name__=='__main__':
    comparison()
    contact('turntable.jpg',[('Front','front'),('Side','side'),('Back','back'),('Three-quarter','three-quarter'),('Reverse key light','relit'),('Neutral clay','clay-front')])
    contact('details.jpg',[('Portrait','face'),('Back hair','hair'),('Silk and jade','fabric'),('Casting hand','casting-hand'),('Resting hand','resting-hand'),('Clavicle and sleeve','shoulder')])
