"""Assemble local review sheets from actual camera renders, preserving aspect ratio."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
root=Path(__file__).resolve().parents[3]
v5=root/'docs/art03'
v6=root/'docs/art03_1'
font=ImageFont.truetype("C:/Windows/Fonts/msjh.ttc",24)
def sheet(name,entries,columns,w=450,h=500):
    rows=(len(entries)+columns-1)//columns
    canvas=Image.new("RGB",(columns*w,rows*(h+44)),"#202426")
    for i,(file,title) in enumerate(entries):
        with Image.open(file) as im:pic=ImageOps.contain(im.convert("RGB"),(w,h))
        x=i%columns*w;y=i//columns*(h+44)
        canvas.paste(pic,(x+(w-pic.width)//2,y+(h-pic.height)//2))
        ImageDraw.Draw(canvas).text((x+12,y+h+3),title,font=font,fill="#efe5cf")
    canvas.save(v6/name,quality=92)
portable=v6/'portable'
sheet("turntable.jpg",[(portable/("6-"+n+".jpg"),t) for n,t in [("front","六版・正面"),("side","側面"),("back","背面")]],3)
sheet("comparison.jpg",[(portable/f"{version}-{file}.jpg",label+"・"+title)
    for file,title in [("front","全身"),("face","眼瞼與鬍根"),("sleeve","肩袖與垂墜")]
    for version,label in [(5,"五版"),(6,"六版")]],2)
sheet("details.jpg",[(portable/("6-"+n+".jpg"),t) for n,t in [("face","臉部"),("hair","後髮"),("hands","施法手"),("left","另一側手勢")]],2)
sheet("board-comparison.jpg",[(v6/(file+".jpg"),title) for file,title in [
    ("game-board-a","正式原版"),("game-board-b","Art01.1"),("game-board-c","Art03 第五版"),("game-board","Art03.1 第六版")]],2,600,400)

# Only these source-checked portable captures are suitable for the Git review page.
import shutil
public=v6/'review'
public.mkdir(exist_ok=True)
for name in ('turntable','comparison','details','board-comparison','game-board','game-lineup','game-gallery','game-above'):
    shutil.copyfile(v6/(name+'.jpg'),public/(name+'.jpg'))
shutil.copyfile(portable/'6-clay.jpg',public/'clay.jpg')
