"""Draw a repeatable silk jacquard height mask from original botanical curves."""
from PIL import Image,ImageDraw
from math import sin,cos,pi
from pathlib import Path
size=768
im=Image.new('L',(size,size),0);d=ImageDraw.Draw(im)
def line(fn,shade,width,count=100):
    pts=[fn(i/count) for i in range(count+1)]
    for ox in (-1,0,1):
        for oy in (-1,0,1):
            d.line([((x+ox)*size,(y+oy)*size) for x,y in pts], fill=shade,width=width,joint='curve')
def blossom(x,y,r):
    for ring,n,scale in [(0,8,1),(1,6,.67),(2,4,.42)]:
        for j in range(n):
            base=2*pi*j/n+ring*.61
            def petal(t):
                a=base+.53*sin(2*pi*t)
                radius=r*scale*(.18+.82*sin(pi*t)**.75)*(1+.10*cos(6*pi*t))
                return x+radius*cos(a),y+radius*sin(a)
            line(petal,205,4)
            for k in (-1,0,1):
                line(lambda t:(x+r*scale*t*.73*cos(base+k*.19),y+r*scale*t*.73*sin(base+k*.19)),115,2)
    d.ellipse(((x-.01)*size,(y-.01)*size,(x+.01)*size,(y+.01)*size),fill=226)
for k in range(2):
    def stem(t):
        return .25+.5*k+.20*sin(2*pi*t+k*pi),t
    line(stem,155,5)
    for j in range(8):
        t=(j+.48)/8
        x,y=stem(t);s=1 if (j+k)%2 else -1
        def leaf(u):
            return x+s*(.135*u+.024*sin(pi*u)),y-.068*u+.031*sin(2*pi*u)
        line(leaf,168,3)
        line(lambda u:(x+s*(.135*u-.018*sin(pi*u)),y-.068*u+.007*sin(pi*u)),148,2)
    blossom(*stem(.29+.42*k),.132)
target=Path(__file__).resolve().parents[3]/'art/source/art03/court-brocade.png'
im.resize((512,512),Image.Resampling.LANCZOS).save(target)
