"""Offline TripoSR runner for the project's Windows CPython environment."""
import argparse
import ctypes
import hashlib
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / ".local-ai/triposr"
SOURCE = BASE / "source/TripoSR"
REV = "107cefdc244c39106fa830359024f6a2f1c78871"
WEIGHT_SHA = "429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee"


def resources():
    status = ctypes.create_string_buffer(64)
    struct.pack_into("I", status, 0, 64)
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(status):
        raise OSError("Cannot measure physical RAM")
    total, available = struct.unpack_from("QQ", status, 8)
    gpu = subprocess.check_output(["nvidia-smi", "--query-gpu=memory.free",
                                   "--format=csv,noheader,nounits"], text=True)
    return dict(ram_total_mib=total >> 20, ram_free_mib=available >> 20,
                vram_free_mib=int(gpu.splitlines()[0]))


def prepare():
    """Adapt a private copy. Preserve the upstream checkout and its licence."""
    if subprocess.check_output(["git", "-C", SOURCE, "rev-parse", "HEAD"], text=True).strip() != REV:
        raise ValueError("Unexpected TripoSR revision")
    subprocess.run(["git", "-C", SOURCE, "diff", "--quiet", "HEAD", "--", "tsr"], check=True)
    dest = BASE / "adapted/tsr"
    shutil.copytree(SOURCE / "tsr", dest, dirs_exist_ok=True, ignore=shutil.ignore_patterns("__pycache__"))

    def replace(name, old, new):
        path = dest / name
        body = path.read_text(encoding="utf-8")
        if body.count(old) != 1:
            raise ValueError(f"Unexpected upstream code in {name}")
        path.write_text(body.replace(old, new), encoding="utf-8")

    replace("system.py", 'map_location="cpu")', 'map_location="cpu", weights_only=True, mmap=True)')
    replace("system.py", "model.load_state_dict(ckpt)", "model.load_state_dict(ckpt, assign=True)")
    replace("utils.py", "import rembg\n", "")
    replace("utils.py", "        image = rembg.remove", "        import rembg\n        image = rembg.remove")
    tokenizer = "models/tokenizers/image.py"
    replace(tokenizer, '''hf_hub_download(
                    repo_id=self.cfg.pretrained_model_name_or_path,
                    filename="config.json",
                )''', repr(str(BASE / "model/vit-config.json")))
    replace("models/isosurface.py", "from torchmcubes import marching_cubes", """from skimage.measure import marching_cubes as cpu_marching_cubes

def marching_cubes(volume, threshold):
    vertices, faces, _, _ = cpu_marching_cubes(volume.cpu().numpy(), threshold, gradient_direction="ascent")
    # skimage returns array-axis coordinates; upstream expects the opposite order here.
    return torch.from_numpy(vertices[:, ::-1].copy()), torch.from_numpy(faces.astype(np.int64))""")


def run(subject):
    import numpy as np
    import torch
    import trimesh
    from PIL import Image
    from tsr.system import TSR
    from tsr.bake_texture import bake_texture

    if not torch.cuda.is_available():
        raise RuntimeError("CUDA runtime unavailable")
    for name, expected in {
        "model.ckpt": WEIGHT_SHA,
        "config.yaml": "74ca708ce086bf68e97709ea6b3d91f14717921c04691e84043f0eb8fcc68e62",
        "vit-config.json": "b87c0270b97db085fd82cf114a761fd0f62ae7914fbd407c752a2260646b689c",
    }.items():
        with (BASE / "model" / name).open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != expected:
                raise ValueError(f"Integrity check failed for {name}")
    paths = {
        "example": SOURCE / "examples/chair.png",
        "master": ROOT / "art/reference/art02/sect-master/front.png",
        "head-study": ROOT / ".local-ai/art03/head-cutout.png",
    }
    path = paths[subject]
    image = Image.open(path).convert("RGBA")
    # Composite existing alpha and pad to square without stretching the subject.
    side = max(image.size)
    canvas = Image.new("RGB", (side, side), (128, 128, 128))
    canvas.paste(image, ((side-image.width)//2, (side-image.height)//2), image.getchannel("A"))
    out = BASE / "output" / subject / str(time.time_ns())
    out.mkdir(parents=True)
    start = time.perf_counter()
    torch.cuda.reset_peak_memory_stats()
    model = TSR.from_pretrained(str(BASE / "model"), "config.yaml", "model.ckpt").eval().to("cuda")
    # Use upstream's smaller query batches, grid and atlas for this first local trial.
    chunk_size, grid_resolution, texture_resolution = 4096, 192, 1024
    model.renderer.set_chunk_size(chunk_size)
    with torch.inference_mode():
        codes = model([canvas], device="cuda")
        # extract_mesh only needs the renderer, decoder and the encoded triplane.
        del model.image_tokenizer, model.tokenizer, model.backbone, model.post_processor
        torch.cuda.empty_cache()
        mesh = model.extract_mesh(codes, False, resolution=grid_resolution)[0]
        model.isosurface_helper = None
        mesh.fix_normals()
        mesh.export(out / "raw.obj")
        # Upstream texture baker queries positions on the CPU.
        model.decoder.cpu()
        cpu_code = codes[0].cpu()
        del codes
        torch.cuda.empty_cache()
        baked = bake_texture(mesh, model, cpu_code, texture_resolution)
        del cpu_code, model
    texture = Image.fromarray((baked["colors"] * 255).astype(np.uint8)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    texture.save(out / "color.png")
    mesh = trimesh.Trimesh(mesh.vertices[baked["vmapping"]], baked["indices"], process=False,
                           visual=trimesh.visual.texture.TextureVisuals(uv=baked["uvs"], image=texture))
    # TripoSR's azimuth-zero view is on +X, with +Z up. glTF uses +Y up.
    mesh.apply_transform([[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1]])
    mesh.export(out / "model.glb")
    # PROCESS_MEMORY_COUNTERS.PeakWorkingSetSize follows the two DWORD header fields.
    counters = ctypes.create_string_buffer(8 + 8 * ctypes.sizeof(ctypes.c_size_t))
    if not ctypes.windll.psapi.GetProcessMemoryInfo(ctypes.c_void_p(-1), counters, len(counters)):
        raise OSError("Cannot measure process peak working set")
    metrics = dict(seconds=time.perf_counter()-start, triangles=len(mesh.faces),
                   chunk_size=chunk_size, grid_resolution=grid_resolution,
                   process_peak_working_set_mib=struct.unpack_from("P", counters, 8)[0] >> 20,
                   gpu_peak_allocated_mib=torch.cuda.max_memory_allocated() >> 20,
                   glb_bytes=(out/"model.glb").stat().st_size, color_texture=texture.size)
    with (out / "model.glb").open("rb") as f:
        metrics["sha256"] = hashlib.file_digest(f, "sha256").hexdigest()
    (out / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(out, metrics)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["prepare", "check", "example", "master", "head-study"])
    action = parser.parse_args().action
    if action == "prepare":
        prepare()
    else:
        current = resources()
        print(current, flush=True)
        if action != "check":
            if current["ram_free_mib"] < 4096 or current["vram_free_mib"] < 5700:
                sys.exit("Resource guard: insufficient available memory; model not loaded")
            os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
                              TORCH_FORCE_WEIGHTS_ONLY_LOAD="1", HF_HOME=str(BASE/"hf"))
            sys.path.insert(0, str(BASE/"adapted"))
            run(action)
