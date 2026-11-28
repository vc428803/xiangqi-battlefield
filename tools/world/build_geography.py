"""Rebuild the offline Terrarium grid from public inputs."""
import concurrent.futures
import json
from pathlib import Path
import urllib.request

import numpy as np
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[2]
cache = root / ".local-ai/world"
cache.mkdir(parents=True, exist_ok=True)



def fetch(url, dest):
    if not dest.exists():
        with urllib.request.urlopen(url, timeout=45) as r:
            dest.write_bytes(r.read())
    return dest


def build_grid():
    # Sample pixel centres on a regular WGS84 grid; preserve metres below sea level.
    lon = np.linspace(120, 122.05, 385)
    lat = np.radians(np.linspace(25.36, 21.85, 641))
    px = np.floor((lon + 180) / 360 * 131072).astype(int)
    py = np.floor((1 - np.arcsinh(np.tan(lat)) / np.pi) / 2 * 131072).astype(int)
    grid = np.zeros((len(py), len(px)), dtype="<i2")

    def read_tile(pair):
        x, y = pair
        path = fetch(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/{x}/{y}.png", cache / f"9-{x}-{y}.png")
        rgb = np.asarray(Image.open(path).convert("RGB"), dtype=np.int32)
        elevation = rgb[:, :, 0] * 256 + rgb[:, :, 1] - 32768
        rows = np.where(py // 256 == y)[0]
        cols = np.where(px // 256 == x)[0]
        grid[np.ix_(rows, cols)] = elevation[np.ix_(py[rows] % 256, px[cols] % 256)]

    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        list(pool.map(read_tile, [(x, y) for x in set(px // 256) for y in set(py // 256)]))
    counties = boundary_data()
    mask = Image.new("1", (385,641))
    draw = ImageDraw.Draw(mask)
    for _, ring in polygons(counties):
        draw.polygon([((x-120)*384/2.05,(25.36-y)*640/3.51) for x,y in ring], fill=1)
    # Coastline comes from the jurisdiction polygons; retain the unmodified DEM for sampling.
    np.packbits(np.asarray(mask), bitorder="little").tofile(root / "public/world/coast.bits")
    grid.tofile(root / "public/world/taiwan.i16")



def boundary_data():
    url = "https://geo.maderaojen.me/datasets/tw-counties/releases/v1/2026-08-07.1/data.geojson"
    return json.loads(fetch(url, cache / "counties.json").read_bytes())


def polygons(data):
    for f in data["features"]:
        geom = f["geometry"]
        groups = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for rings in groups:
            yield f["properties"]["COUNTYNAME"], rings[0]


def counties_for_peaks():
    path = root / "src/features/world/mountains.json"
    peaks = json.loads(path.read_bytes())
    for name, ring in polygons(boundary_data()):
        coords = np.array(ring)
        x, y = coords[:-1,0], coords[:-1,1]
        dx, dy = np.diff(coords[:,0]), np.diff(coords[:,1])
        for p in peaks:
            lon, lat = p["longitude"], p["latitude"]
            if lon<x.min()-.001 or lon>x.max()+.001 or lat<y.min()-.001 or lat>y.max()+.001:
                continue
            inside = np.sum(((y>lat)!=((y+dy)>lat)) & (lon<x+(lat-y)*dx/np.where(dy==0,1,dy))) % 2
            t = np.clip(((lon-x)*dx+(lat-y)*dy)/np.maximum(1e-14,dx*dx+dy*dy),0,1)
            boundary = np.min((lon-x-t*dx)**2+(lat-y-t*dy)**2)<.0006**2
            if (inside or boundary) and name not in p["administrativeAreas"]:
                p["administrativeAreas"].append(name)
    path.write_text(json.dumps(peaks,ensure_ascii=False,indent=1)+"\n",encoding="utf8")


if __name__ == "__main__":
    build_grid()
    counties_for_peaks()