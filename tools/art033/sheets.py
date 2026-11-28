"""Arrange unretouched browser screenshots, retaining identical crops per comparison."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

folder = Path(__file__).resolve().parents[2] / 'docs/art03_3'
font = ImageFont.truetype('C:/Windows/Fonts/msjh.ttc', 24)

def sheet(name, cells, crop, size, columns):
    w, h = size
    rows = (len(cells) + columns - 1) // columns
    page = Image.new('RGB', (columns*w, rows*(h+38)), '#263536')
    ink = ImageDraw.Draw(page)
    for index, (key, caption) in enumerate(cells):
        x, y = index%columns*w, index//columns*(h+38)
        ink.text((x+8,y+2), caption, font=font, fill='#efdfc0')
        with Image.open(folder/(key+'.jpg')) as frame:
            page.paste(frame.crop(crop).resize(size, Image.Resampling.LANCZOS), (x,y+38))
    page.save(folder/(name+'.jpg'), quality=94)

sheet('levels', [('full-B-auto-red','第六版高精度預覽'),('full-C-0-red','LOD 0 · Gallery'),('full-C-1-red','LOD 1 · 棋盤'),('full-C-2-red','LOD 2 · 遠景')], (381,158,811,760),(370,518),2)
sheet('faces',[('face-B-auto-red','第六版高精度預覽'),('face-C-0-red','LOD 0 · 同鏡位')], (430,150,763,600),(333,450),2)
sheet('sides',[('full-D-0-red','紅方'),('full-D-0-black','黑方')], (381,158,811,760),(370,518),2)
sheet('stone',[('base-D-legacy-red','Art03.2 · 1,920 面'),('base-D-auto-red','Art03.3 · 420 面')], (260,120,940,680),(442,364),2)
sheet('boards',[('board-A-auto-red','A · 正式棋盤'),('board-B-auto-red','B · 高精度研究網格'),('board-C-auto-red','C · 棋盤 LOD 1'),('board-D-auto-red','D · 棋盤 LOD 1、青石與環境光')],(0,46,1200,800),(640,402),2)
sheet('board-master',[('board-A-auto-red','正式掌門 · 原大像素裁切'),('board-C-auto-red','LOD 1 · 同距離')],(485,490,709,710),(336,330),2)
