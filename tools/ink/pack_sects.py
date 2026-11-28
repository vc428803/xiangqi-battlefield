"""Process one original 4 by 2 turntable into cardinal and diagonal faction sheets."""
from pathlib import Path
import argparse
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
WIDTH, HEIGHT = 384, 448

def garment_mask(frame):
    pixels = np.array(frame)
    r, g, b = pixels[:, :, :3].astype(float).transpose(2, 0, 1) / 255
    # Select deep cinnabar woven fabric. Warm skin has higher green-to-red.
    mask = np.clip((.66 - g / np.maximum(.01, r)) * 13, 0, 1)
    mask *= np.clip((r - b - .09) * 9, 0, 1)
    # Preserve the face, hairline, and neutral highlights. Only dark warm
    # weave is dyed. Alpha protects empty gutters during mask downsampling.
    mask[:int(frame.height*.23), :] = 0
    mask *= pixels[:, :, 3]/255
    return Image.fromarray(np.round(mask*255).astype('uint8'))
def pack(role):
    source = Image.open(ROOT / 'art/source/sects' / (role+'.png')).convert('RGBA')
    w, h = source.size
    if source.getchannel('A').getextrema() != (0, 255):
        raise ValueError('Expected transparent original')
    frames = []
    for i in range(8):
        x, y = i % 4, i // 4
        frame = source.crop((x*w//4, y*h//2, (x+1)*w//4, (y+1)*h//2))
        alpha = frame.getchannel('A').point(lambda a: a if a >= 16 else 0)
        frame.putalpha(alpha)
        frames.append(frame.crop(alpha.getbbox()))
    scale = min((WIDTH-14)/max(f.width for f in frames), (HEIGHT-20)/max(f.height for f in frames))
    out = ROOT / 'fixtures/sects/atlas' / role
    out.mkdir(parents=True, exist_ok=True)
    masks = []
    for start, label in enumerate(('cardinal', 'diagonal')):
        sheet = Image.new('RGBA', (WIDTH*2, HEIGHT*2))
        mask = Image.new('L', sheet.size)
        for slot, source_frame in enumerate(frames[start::2]):
            frame = source_frame.resize((round(source_frame.width*scale), round(source_frame.height*scale)), Image.Resampling.LANCZOS)
            silhouette = frame.getchannel('A').point(lambda a: 255 if a >= 97 else 0).getbbox()
            anchor = (slot%2*WIDTH+(WIDTH-frame.width)//2, (slot//2+1)*HEIGHT-11-silhouette[3])
            sheet.paste(frame, anchor)
            mask.paste(garment_mask(frame), anchor)
        sheet.save(out / f'{label}-red.webp', lossless=True, method=4)
        masks.append(mask.resize((WIDTH, HEIGHT), Image.Resampling.BOX))
    Image.merge('RGB', (*masks, Image.new('L', masks[0].size))).save(out/'cloth.png', optimize=True)
if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('role')
    pack(parser.parse_args().role)
