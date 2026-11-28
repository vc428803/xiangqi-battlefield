"""Exercise the public Microsoft example anonymously. Accepts no user images or tokens."""
import base64
import http.cookiejar
import json
from pathlib import Path
import re
import uuid
import urllib.request

from formats import glb_document, sha

SPACE = "https://microsoft-trellis-2.hf.space"
EXAMPLE = ("https://huggingface.co/spaces/microsoft/TRELLIS.2/resolve/main/assets/example_image/"
           "0a34fae7ba57cb8870df5325b9c30ea474def1b0913c19c596655b85a79fdee4.webp")
ROOT = Path(__file__).resolve().parents[2]


def main():
    session = uuid.uuid4().hex
    output = ROOT / "art/local/art02/trellis-example" / session
    output.mkdir(parents=True)
    client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def get(path):
        return client.open(SPACE + path, timeout=180)

    with get("/config") as response:
        config = json.load(response)
    endpoints = {d["api_name"]: d for d in config["dependencies"]}
    components = {c["id"]: c for c in config["components"]}

    def call(name, inputs):
        dependency = endpoints[name]
        # The raw queue expects a slot for gr.State even though the named API hides it.
        values = iter(inputs)
        data = [None if components[i]["type"] == "state" else next(values)
                for i in dependency["inputs"]]
        if list(values):
            raise ValueError("Unexpected extra input for " + name)
        payload = dict(fn_index=dependency["id"], session_hash=session, data=data)
        request = urllib.request.Request(SPACE + "/gradio_api/queue/join",
                                         data=json.dumps(payload).encode(),
                                         headers={"Content-Type": "application/json"})
        with client.open(request, timeout=45) as response:
            event = json.load(response)["event_id"]
        with get("/gradio_api/queue/data?session_hash=" + session) as stream:
            for line in stream:
                if not line.startswith(b"data:"):
                    continue
                message = json.loads(line[5:])
                if message.get("event_id") != event:
                    continue
                kind = message.get("msg")
                detail = str(message.get("log", ""))[:600]
                print(name, kind, detail, flush=True)
                if kind == "process_completed":
                    if not message.get("success"):
                        raise RuntimeError(f"{name}: {message['output'].get('error')}")
                    return message["output"]["data"]
        raise RuntimeError("Event stream ended before completion")

    call("start_session", [])
    image = call("preprocess_image", [dict(path=EXAMPLE, url=EXAMPLE,
                                          meta={"_type": "gradio.FileData"})])[0]
    with get("/gradio_api/info") as response:
        params = json.load(response)["named_endpoints"]["/image_to_3d"]["parameters"]
    overrides = {"image": image, "resolution": "512", "seed": 0}
    results = call("image_to_3d", [overrides.get(p["parameter_name"], p["parameter_default"])
                                   for p in params])
    for html in results:
        if isinstance(html, str):
            preview = re.search(r'src="data:image/(jpeg|png);base64,([A-Za-z0-9+/=]+)"', html)
            if preview:
                (output / ("preview." + preview[1])).write_bytes(base64.b64decode(preview[2], validate=True))
                break
    asset = call("extract_glb", [100000, 1024])[0]
    url = asset.get("url") or (SPACE + "/gradio_api/file=" + urllib.parse.quote(asset["path"]))
    if not url.startswith(SPACE + "/gradio_api/file="):
        raise ValueError("Unexpected download URL")
    with client.open(url, timeout=120) as response:
        model = response.read(150_000_001)
    if len(model) > 150_000_000:
        raise ValueError("Model exceeds review limit")
    glb_document(model)
    (output / "example.glb").write_bytes(model)
    (output / "sha256.txt").write_text(sha(model), encoding="ascii")
    print(output, len(model), sha(model))


if __name__ == "__main__":
    main()
