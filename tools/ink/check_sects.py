"""Validate the eight independently pictured views and atlas gutters."""
from pathlib import Path
import hashlib
import json
from PIL import Image

root = Path(__file__).resolve().parents[2]
report = {}
for role in ('GENERAL', 'ADVISOR', 'ELEPHANT', 'CHARIOT', 'HORSE', 'CANNON', 'SOLDIER'):
    path = root/'fixtures/sects/atlas'/role
    source = root/'art/source/sects'/(role+'.png')
    assert source.is_file()
    metrics = []
    images = set()
    for orientation in ('cardinal', 'diagonal'):
        with Image.open(path/(orientation+'-red.webp')) as atlas:
            assert atlas.mode == 'RGBA' and atlas.size == (768, 896)
            for i in range(4):
                x, y = i%2*384, i//2*448
                cell = atlas.crop((x,y,x+384,y+448))
                images.add(hashlib.sha256(cell.tobytes()).digest())
                bounds = cell.getchannel('A').point(lambda a: 255 if a>=97 else 0).getbbox()
                assert bounds and bounds[0]>=5 and bounds[2]<=379 and bounds[1]>=5
                assert 432<=bounds[3]<=438, (role,orientation,i,bounds)
                metrics.append(bounds)
    assert len(images)==8
    with Image.open(path/'cloth.png') as mask:
        assert mask.size==(384,448) and mask.mode=='RGB'
    report[role]={'bytes':sum(p.stat().st_size for p in path.iterdir() if p.is_file()),'bounds':metrics}
(root/'docs/seven-sects/atlas.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
