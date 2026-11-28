"""Run Tencent's pinned multiview shape pipeline offline, one GPU stage at a time."""
import argparse
import gc
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / ".local-ai/hunyuan"
SOURCE = BASE / "source"
WEIGHT = BASE / "model/model.fp16.safetensors"
CONFIG = BASE / "model/config.yaml"
sys.path[:0] = [str(BASE / "extra"), str(SOURCE)]
os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
                  HF_HOME=str(BASE / "hf"), TORCH_HOME=str(BASE / "torch"),
                  HF_HUB_DISABLE_TELEMETRY="1", PYTORCH_NVML_BASED_CUDA_CHECK="1")


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def foreground(path):
    import cv2
    import numpy as np
    from PIL import Image

    image = Image.open(path).convert("RGBA")
    if image.getchannel("A").getextrema()[0] == 0:
        return image
    rgb = np.array(image.convert("RGB"))
    # Neutral studio backdrop. Keep interior neutral silk inside the external contour.
    bg = np.median(rgb[:, :8], axis=(0, 1))
    delta = np.max(np.abs(rgb.astype(float) - bg), axis=2)
    mask = np.where(delta > 18, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype("uint8")
    mask[delta < 4] = cv2.GC_BGD
    mask[delta > 65] = cv2.GC_FGD
    cv2.setRNGSeed(17)
    cv2.grabCut(rgb, mask, None, None, None, 4, cv2.GC_INIT_WITH_MASK)
    image.putalpha(Image.fromarray(((mask % 2) * 255).astype("uint8")))
    return image


def run(subject):
    import psutil
    if subject == "master":
        for record in (BASE / "output/example").glob("*/metrics.json"):
            info = json.loads(record.read_text())
            mesh_file = record.with_name("model.glb")
            if mesh_file.is_file() and info["faces"] > 0 and digest(mesh_file) == info["sha256"]:
                break
        else:
            raise SystemExit("Export and verify the official example before running the character")
    free_ram = psutil.virtual_memory().available >> 20
    free_gpu = int(subprocess.check_output(["nvidia-smi", "--query-gpu=memory.free",
                   "--format=csv,noheader,nounits"], text=True).splitlines()[0])
    print(f"Available RAM {free_ram} MiB, GPU {free_gpu} MiB", flush=True)
    if free_ram < 4096 or free_gpu < 5700:
        raise SystemExit("Resource guard: 4096 MiB system RAM and 5700 MiB VRAM required")
    if subprocess.check_output(["git", "-C", SOURCE, "rev-parse", "HEAD"], text=True).strip() != "f8db63096c8282cb27354314d896feba5ba6ff8a":
        raise ValueError("Unrecognized upstream revision")
    if digest(CONFIG) != "315fd5bf601d1d103130b9fda202f1bd28eda495e68ed1621bc823d5519c5e5b" or digest(WEIGHT) != "d36f5881bcdc56726b73e517cd444c13c60732431622da7268145355c8d38e9c":
        raise ValueError("Unexpected model or config checksum")
    import torch
    import yaml
    from accelerate import init_empty_weights
    from safetensors import safe_open
    from hy3dgen.shapegen.pipelines import Hunyuan3DDiTFlowMatchingPipeline, instantiate_from_config

    config = yaml.safe_load(CONFIG.read_text())
    def load_stage(name):
        print("Loading", name, flush=True)
        with init_empty_weights(include_buffers=False):
            module = instantiate_from_config(config[name])
        with safe_open(str(WEIGHT), framework="pt", device="cpu") as archive:
            prefix = name + "."
            weights = {key[len(prefix):]: archive.get_tensor(key).to("cuda")
                       for key in archive.keys() if key.startswith(prefix)}
        # The released decoder checkpoint omits the point encoder used for training.
        if name == "vae":
            for unused in ("encoder", "pre_kl"):
                delattr(module, unused)
            weights = {k:v for k,v in weights.items() if not k.startswith(("encoder.", "pre_kl."))}
        module.load_state_dict(weights, assign=True)
        return module.eval().to(device="cuda", dtype=torch.float16)

    class StagedPipeline(Hunyuan3DDiTFlowMatchingPipeline):
        def __init__(self):
            self.device, self.dtype = torch.device("cuda"), torch.float16
            self.scheduler = instantiate_from_config(config["scheduler"])
            self.image_processor = instantiate_from_config(config["image_processor"])
            self.conditioner = load_stage("conditioner")
            self.model = None
            params = config["vae"]["params"]
            self.vae = SimpleNamespace(latent_shape=(params["num_latents"], params["embed_dim"]))

        def encode_cond(self, image, additional_cond_inputs, **kwargs):
            indices = additional_cond_inputs["view_idxs"]
            if list(image.shape[:2]) != [1, 3] or list(indices[0]) != [0, 1, 2]:
                raise ValueError("Unexpected multiview batch")
            print("Joint conditioning", tuple(image.shape), indices, flush=True)
            encoded = super().encode_cond(image, additional_cond_inputs, **kwargs)
            del self.conditioner
            gc.collect()
            torch.cuda.empty_cache()
            self.model = load_stage("model")
            return encoded

        def _export(self, *args, **kwargs):
            del self.model
            gc.collect()
            torch.cuda.empty_cache()
            self.vae = load_stage("vae")
            # Use the upstream dense decoder and CPU Lewiner surface extraction.
            return super()._export(*args, **kwargs)

    source = SOURCE / "assets/example_mv_images/1" if subject == "example" else ROOT / "art/reference/art02/sect-master"
    paths = {tag: source / (("side" if subject == "master" and tag == "left" else tag) + ".png")
             for tag in ("front", "left", "back")}
    views = {tag: foreground(path) for tag, path in paths.items()}
    start = time.perf_counter()
    with torch.inference_mode():
        pipeline = StagedPipeline()
        mesh = pipeline(image=views, generator=torch.Generator(device="cpu").manual_seed(12345),
                        num_inference_steps=30, octree_resolution=192, num_chunks=2048,
                        output_type="trimesh", enable_pbar=False)[0]
    if mesh is None or mesh.is_empty:
        raise ValueError("Empty mesh")
    output = BASE / "output" / subject / str(time.time_ns())
    output.mkdir(parents=True)
    model = output / "model.glb"
    mesh.export(model)
    metrics = dict(sha256=digest(model), inputs={tag:digest(path) for tag,path in paths.items()},
                   faces=len(mesh.faces), vertices=len(mesh.vertices), seconds=time.perf_counter()-start,
                   gpu_peak_reserved_mib=torch.cuda.max_memory_reserved() >> 20,
                   gpu_peak_allocated_mib=torch.cuda.max_memory_allocated() >> 20,
                   process_peak_working_set_mib=psutil.Process().memory_info().peak_wset >> 20)
    (output / "metrics.json").write_text(json.dumps(metrics, indent=2))
    print(output, metrics, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("subject", choices=["example", "master"])
    run(parser.parse_args().subject)
