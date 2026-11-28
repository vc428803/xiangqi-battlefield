"""One fixed, resumable sect-master experiment. Offline preflight is the default."""
import argparse
import base64
import json
import os
from pathlib import Path
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import UUID
from formats import glb_document, png_size, sha

ROOT = Path(__file__).resolve().parents[2]
REFS = ROOT / "art/reference/art02/sect-master"
RUN = ROOT / "art/local/art02/sect-master"
ENDPOINT = "/openapi/v1/multi-image-to-3d"
PRICE = 30
PARAMS = dict(ai_model="meshy-7.1", texture_model="meshy-7", geometry_resolution="standard",
              should_texture=True, texture_resolution="2k", enable_pbr=True,
              target_formats=["glb"], should_remesh=False)


def references(folder):
    images, hashes, sizes = [], [], []
    for name in ("front", "side", "back"):
        path = folder / (name+".png")
        if path.stat().st_size > 20_000_000:
            raise ValueError("Reference exceeds 20 MB")
        data = path.read_bytes()
        sizes.append(png_size(data))
        hashes.append(sha(data))
        images.append("data:image/png;base64," + base64.b64encode(data).decode("ascii"))
    if len(set(hashes)) != 3 or len(set(sizes)) != 1:
        raise ValueError("Need three distinct, equally sized views")
    return images, hashes


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Client:
    def __init__(self):
        self.opener = build_opener(NoRedirect())

    def read(self, req, limit):
        try:
            with self.opener.open(req, timeout=90) as response:
                data = response.read(limit+1)
        except HTTPError as error:
            raise RuntimeError(f"Meshy HTTP {error.code}") from None
        except (URLError, OSError):
            raise RuntimeError("HTTPS transfer interrupted") from None
        if len(data)>limit:
            raise ValueError("Response exceeds size limit")
        return data

    def api(self, path, payload=None):
        key = os.environ.get("MESHY_API_KEY")
        if not key:
            raise ValueError("MESHY_API_KEY unavailable")
        headers = {"Authorization":"Bearer "+key, "Content-Type":"application/json"}
        req = Request("https://api.meshy.ai"+path, data=None if payload is None else json.dumps(payload).encode(),
                      headers=headers)
        return json.loads(self.read(req, 2_000_000))

    def asset(self, url):
        parsed = urlsplit(url)
        if (parsed.scheme,parsed.netloc)!=("https","assets.meshy.ai"):
            raise ValueError("Unexpected asset origin")
        return self.read(Request(url), 256*1024*1024)


def atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
        try:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        except BaseException:
            f.close()
            tmp.unlink(missing_ok=True)
            raise
    try:
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def record(run, state):
    atomic(run/"task.json",json.dumps(state,indent=2).encode())


def begin(client, run, folder, approved, params=None):
    options = dict(PARAMS) if params is None else params
    if approved != PRICE or options != PARAMS:
        raise ValueError("Requires reviewed exact parameters and explicit 30-credit approval")
    images, hashes = references(folder)
    if client.api("/openapi/v1/balance")["balance"] < PRICE:
        raise ValueError("Insufficient credits")
    run.mkdir(parents=True,exist_ok=True)
    # This permanent claim is acquired before the first POST, including across processes.
    with (run/"submission.claim").open("x") as f:
        json.dump({"sha256":hashes,"parameters":options,"maximum_credits":PRICE},f)
        f.flush()
        os.fsync(f.fileno())
    state={"status":"SUBMISSION_UNCONFIRMED","input_sha256":hashes,"params":options}
    record(run,state)
    reply=client.api(ENDPOINT,{**options,"image_urls":images})
    state.update(id=str(UUID(reply["result"])),status="SUBMITTED")
    record(run,state)
    return state


def resume(client,run,recover=None,interval=10,attempts=180):
    if (run/"task.json").exists():
        state=json.loads((run/"task.json").read_text())
    else:
        claim=json.loads((run/"submission.claim").read_text())
        state={"status":"SUBMISSION_UNCONFIRMED","params":claim["parameters"],"input_sha256":claim["sha256"]}
    if state.get("download_complete") and all(
            (run/e["file"]).is_file() and sha((run/e["file"]).read_bytes())==e["sha256"]
            for e in state["files"].values()):
        return
    if recover:
        if "id" in state or state["status"]!="SUBMISSION_UNCONFIRMED":
            raise ValueError("Recovery only applies to an unconfirmed submission")
        recovered=str(UUID(recover))
        task=client.api(ENDPOINT+"/"+recovered)
        if task.get("id")!=recovered:
            raise ValueError("Unrecognized recovery task")
        state["id"]=recovered
        record(run,state)
    if "id" not in state:
        raise ValueError("Reconcile task ID with account history; never repeat POST")
    for _ in range(attempts):
        task=client.api(ENDPOINT+"/"+str(UUID(state["id"])))
        status=task["status"]
        if task.get("id")!=state["id"] or status not in {"PENDING","IN_PROGRESS","SUCCEEDED","FAILED","CANCELED"}:
            raise ValueError("Unexpected task identity or status")
        state.update(status=status,consumed_credits=task.get("consumed_credits"))
        record(run,state)
        if status=="SUCCEEDED":
            download(client,run,state,task)
            return
        if status in ("FAILED","CANCELED"):
            raise ValueError("Generation "+status)
        time.sleep(interval)
    raise ValueError("Polling window ended; resume using the recorded ID")


def download(client,run,state,task):
    assets={"master.glb":task["model_urls"]["glb"]}
    for index,maps in enumerate(task.get("texture_urls") or []):
        for name in ("base_color","metallic","roughness","normal","emission"):
            if maps.get(name):
                assets[f"{index}-{name}"]=maps[name]
    entries=state.setdefault("files",{})
    for name,url in assets.items():
        previous=entries.get(name)
        if previous:
            target=run/previous["file"]
            if target.is_file() and sha(target.read_bytes())==previous["sha256"]:
                continue
        data=client.asset(url)
        filename=name
        if name.endswith(".glb"):
            glb_document(data)
        elif data.startswith(b'\x89PNG\r\n\x1a\n'):
            filename+=".png"
        elif data.startswith(b'\xff\xd8\xff'):
            filename+=".jpg"
        else:
            raise ValueError("Unexpected texture encoding")
        digest=sha(data)
        if previous and previous["sha256"]!=digest:
            raise ValueError("Previously recorded SHA-256 differs")
        target=run/filename
        atomic(target,data)
        if sha(target.read_bytes())!=digest:
            raise ValueError("Disk SHA-256 mismatch")
        entries[name]={"file":filename,"sha256":digest,"bytes":len(data)}
        record(run,state)
    state["download_complete"]=True
    record(run,state)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command",choices=["plan","balance","submit","resume"],default="plan",nargs="?")
    parser.add_argument("--approved-upload-and-credits",type=int,default=0)
    parser.add_argument("--verified-account-task-id")
    args=parser.parse_args()
    try:
        if args.command=="plan":
            print(json.dumps({"params":PARAMS,"quoted_credits":PRICE,"references":references(REFS)[1]}))
        elif args.command=="balance":
            print(Client().api("/openapi/v1/balance")["balance"])
        elif args.command=="submit":
            print(begin(Client(),RUN,REFS,args.approved_upload_and_credits)["id"])
        else:
            resume(Client(),RUN,args.verified_account_task_id)
    except (ValueError,OSError,RuntimeError,KeyError) as exc:
        parser.exit(1,f"{exc}\n")
