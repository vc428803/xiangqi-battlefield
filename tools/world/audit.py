"""Check the catalogue against CC0 Wikidata geographic statements and resolve stable anchors."""
import json
import math
from pathlib import Path
import numpy as np

root=Path(__file__).resolve().parents[2]
src=root/'src/features/world'
def parsed(path):
    return json.loads(path.read_bytes())
claims={}
for path in (root/'.local-ai/world').glob('claims-*.json'):
    claims.update(parsed(path)['entities'])
peaks=parsed(src/'mountains.json')
windows=parsed(src/'detail.json')
dem=np.fromfile(root/'public/world/taiwan.i16',dtype='<i2').reshape(641,385)
def sample(a,x,y):
    i,j=int(x),int(y)
    s,t=x-i,y-j
    return (a[j,i]*(1-s)+a[j,i+1]*s)*(1-t)+(a[j+1,i]*(1-s)+a[j+1,i+1]*s)*t
def preferred(c,key):
    statements=[s for s in c.get(key,[]) if s['rank']!='deprecated' and 'datavalue' in s['mainsnak']]
    return [s['mainsnak']['datavalue']['value'] for s in sorted(statements,key=lambda s:s['rank']!='preferred')]
audit={}
for p in peaks:
    c=claims.get(p.get('qid'),{}).get('claims',{})
    coords=[v for v in preferred(c,'P625') if v.get('globe','').endswith('Q2')]
    ele=[float(v['amount']) for v in preferred(c,'P2044') if v.get('unit','').endswith('Q11573')]
    lat,lon=p['latitude'],p['longitude']
    delta=round(111195*math.hypot(coords[0]['latitude']-lat,(coords[0]['longitude']-lon)*math.cos(math.radians(lat)))) if coords else None
    x,y=(lon-120)*384/2.05,(25.36-lat)*640/3.51
    h=sample(dem,x,y)
    for w in windows:
        u,v=(x-w['col'])*w['sub'],(y-w['row'])*w['sub']
        n=w['span']*w['sub']
        if not (0<=u<n and 0<=v<n):continue
        a=np.fromfile(root/'public/world/detail'/w['file'],dtype='<i2').reshape(n+1,n+1)
        h+=(sample(a,u,v)-h)*min(1,min(u,v,n-u,n-v)/w['sub'])
    audit[p['id']]=dict(surface=round(h,2),coordinateDeltaM=delta,comparisonElevation=ele[0] if ele else None)
(src/'audit.json').write_text(json.dumps(audit,indent=1)+'\n',encoding='utf8')
