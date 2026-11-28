"""Extract nested geographic windows from the public Tilezen Skadi HGT mosaic."""
import gzip
import hashlib
import json
import math
from functools import lru_cache
from pathlib import Path
from urllib.request import urlopen
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/world/detail"
CACHE = ROOT / ".local-ai/world"
CAT = ROOT / "src/features/world"
DX, DY = 2.05/384, 3.51/640
HASHES = {
    "N22E120": "38b3bed7180261679c7c79d5136711c9f1bdee82cd2d52a6dfd327f487786827",
    "N23E120": "2a63690294d96f624e41099483dd0c02d33078afa879d41ac8c4f29ea55fae85",
    "N23E121": "7b6db635fe8b2719aa775d36eb35deb75b0195bd0fa9f1b669c5316a94b5b1ae",
    "N24E121": "0222394fc4f47e154d9271d82c99ca73a44e6e25a2b6e0a48c81d7bd5a169267",
    "N25E121": "84e3c158800216366fbd81ba5664a4725ea2661be3cf2d3e5d0595723438aad8",
}
NAMES = ["玉山主峰", "雪山主峰", "合歡山主峰", "七星山", "北大武山"]


@lru_cache(maxsize=8)
def tile(lat, lon):
    name = f"N{lat:02}E{lon:03}"
    path = CACHE / (name + ".hgt.gz")
    if not path.exists():
        with urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/skadi/N{lat:02}/{name}.hgt.gz", timeout=90) as r:
            payload = r.read()
        assert len(gzip.decompress(payload)) == 3601**2*2
        path.write_bytes(payload)
    content = path.read_bytes()
    if hashlib.sha256(content).hexdigest() != HASHES[name]:
        raise ValueError(f"Unexpected Skadi source: {name}")
    return np.frombuffer(gzip.decompress(content), dtype=">i2").reshape(3601,3601)


def window(col,row,span,sub):
    # Nearest original sample; never insert synthetic high-frequency elevations.
    x = 120+(col+np.arange(span*sub+1)/sub)*DX
    y = 25.36-(row+np.arange(span*sub+1)/sub)*DY
    a = np.zeros((len(y),len(x)),dtype="<i2")
    for lat in np.unique(np.floor(y).astype(int)):
        for lon in np.unique(np.floor(x).astype(int)):
            jj,ii=np.where(np.floor(y)==lat)[0],np.where(np.floor(x)==lon)[0]
            raw=tile(lat,lon)
            a[np.ix_(jj,ii)]=raw[np.ix_(np.rint((lat+1-y[jj])*3600).astype(int),np.rint((x[ii]-lon)*3600).astype(int))]
    assert a.min() > -32000
    return a


if __name__ == "__main__":
    OUT.mkdir(parents=True,exist_ok=True)
    peaks=json.loads((CAT/"mountains.json").read_bytes())
    manifest=[]
    for name in NAMES:
        p=next(p for p in peaks if p["name"]==name)
        u,v=(p["longitude"]-120)/DX,(25.36-p["latitude"])/DY
        for level,span,sub in [("region",32,4),("peak",8,16)]:
            col,row=(math.floor(n/8+.5)*8-span//2 for n in (u,v)) if level=="region" else (math.floor(n/8)*8 for n in (u,v))
            path=f'{p["id"]}-{level}.i16'
            a=window(col,row,span,sub)
            a.tofile(OUT/path)
            manifest.append(dict(id=p["id"],level=level,col=col,row=row,span=span,sub=sub,file=path))
    (CAT/"detail.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf8")
