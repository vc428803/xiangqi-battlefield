"""Pair actual Chrome captures at one scale for phone review."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
out=Path(__file__).resolve().parents[2]/'docs/art03_2'
font=ImageFont.truetype('C:/Windows/Fonts/msjh.ttc',24)
def compare(name,panels,w=780):
    h=round(w*754/1200)
    result=Image.new('RGB',(w,(h+40)*len(panels)),'#233332')
    draw=ImageDraw.Draw(result)
    for index,(file,caption) in enumerate(panels):
        with Image.open(out/(file+'.jpg')) as original:
            pic=original.crop((0,46,1200,800)).resize((w,h),Image.Resampling.LANCZOS)
        y=index*(h+40)
        draw.text((12,y+3),caption,font=font,fill='#efe4cb')
        result.paste(pic,(0,y+40))
    result.save(out/(name+'.jpg'),quality=92)
compare('battlefield',[('board-A-red-off','A　正式美術'),('board-D-red-off','D　第六版掌門、青石底座與仙域光影')])
compare('pedestals',[('base-B-red-off','B　原版玉石底座'),('base-C-red-off','C　青石、古金雕紋與嵌玉')])
compare('gallery',[('full-A-red-off','A　原版掌門'),('full-D-red-off','D　第六版・紅方'),('full-D-black-off','D　第六版・黑方')],650)
compare('light',[('full-C-red-off','C　原有主光與環境光'),('full-D-red-off','D　暖側光、冷色輪廓光與環境反射')],650)
