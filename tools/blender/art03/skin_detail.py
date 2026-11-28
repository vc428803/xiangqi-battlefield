"""Extract only band-limited skin detail from the private front study, suppressing lighting."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
root=Path(__file__).resolve().parents[3]/'.local-ai/art03'
im=Image.open(root/'head-reference.png').convert('RGB').resize((1200,1312))
rgb=np.asarray(im).astype(float)
low=np.asarray(im.filter(ImageFilter.GaussianBlur(12))).astype(float)
y,x=np.mgrid[0:1312,0:1200]
def area(cx,cy,wx,wy):
    return np.exp(-(((x-cx)/wx)**2+((y-cy)/wy)**2)**2)
mask=np.maximum.reduce([area(600,499,151,52),area(459,744,71,64),area(747,744,71,64),
                        area(595,908,80,13),area(600,720,31,59),area(530,794,31,32),area(670,794,31,32)])
residual=np.clip(rgb-low,-36,36)
residual*=mask[:,:,None]
Image.fromarray(np.uint8(np.clip(128+residual*2.1,0,255))).save(root/'skin-frequency.png')
