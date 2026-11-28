"""Assemble review plates and timed WebPs from captured browser pixels."""
import json
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2]
photos = root/'docs/seven-sects'
cache = root/'.local-ai/sect-frames'

def rows(names, box, output):
    crops = [Image.open(photos/(name+'.jpg')).crop(box) for name in names]
    plate = Image.new('RGB', (crops[0].width, sum(im.height for im in crops)))
    y = 0
    for im in crops:
        plate.paste(im, (0, y))
        y += im.height
    plate.save(photos/(output+'.jpg'), quality=94)

for name in ('orbit','combat','formation','opening','gallery'):
    times = json.loads((cache/(name+'-times.json')).read_text())
    frames = [Image.open(cache/f'{name}-{i}.jpg').resize((900,600), Image.Resampling.LANCZOS) for i in range(len(times))]
    durations = [max(20,round(b-a)) for a,b in zip(times,times[1:])] + [420]
    frames[0].save(photos/(name+'.webp'), save_all=True, append_images=frames[1:], duration=durations, loop=0, quality=84, method=4)
    if name not in ('orbit','gallery'):
        # Movement occupies the first 700ms, support and damage follow.
        peak = min(range(len(times)),key=lambda i:abs(times[i]-times[0]-1200))
        Image.open(cache/f'{name}-{peak}.jpg').save(photos/(name+'-active.jpg'),quality=95)

rows(['gallery','black'], (0,499,1200,748), 'factions')
rows(['old','gallery'], (0,499,1200,748), 'generations')
rows(['master-before','master-after'], (420,489,780,635), 'master-detail')
