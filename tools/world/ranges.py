"""Join Wikidata P4552 claims by OSM wikidata tag, keeping missing claims explicit."""
import json
import sys
from pathlib import Path
from urllib.parse import urlencode
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_geography import cache, fetch, root

path = root / "src/features/world/mountains.json"
data = json.loads(path.read_bytes())
ids = list(dict.fromkeys(p["qid"] for p in data if p.get("qid")))
names = {"Q716198":"玉山山脈","Q713776":"雪山山脈","Q710305":"中央山脈","Q575665":"大屯火山群"}
for i in range(0, len(ids), 35):
    params = urlencode({"action":"wbgetentities","ids":"|".join(ids[i:i+35]),"props":"claims","format":"json"})
    records = json.loads(fetch("https://www.wikidata.org/w/api.php?"+params,cache/f"claims-{i}.json").read_bytes())["entities"]
    for p in data:
        claims = records.get(p.get("qid"),{}).get("claims",{}).get("P4552",[])
        for c in claims:
            key = c["mainsnak"].get("datavalue",{}).get("value",{}).get("id")
            if key in names:
                p["rangeClaim"] = names[key]
                break
path.write_text(json.dumps(data,ensure_ascii=False,indent=1)+"\n",encoding="utf8")
