"""Blender background neutral-clay turntable for the four Art02.1E candidates."""
import argparse
import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from formats import glb_document, sha

parser = argparse.ArgumentParser()
parser.add_argument("candidate", choices=("A", "B", "C", "D"))
parser.add_argument("--run", type=Path)
opts = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
if bpy.context.preferences.filepaths.use_scripts_auto_execute:
    raise RuntimeError("Disable autoexec")
base = ROOT / ".local-ai/hunyuan/output"
version = "sect-master.blend" if opts.candidate == "A" else "sect-master-v2.blend"
bpy.ops.wm.open_mainfile(filepath=str(ROOT / "art/source/art01" / version), use_scripts=False, load_ui=False)
scene = bpy.context.scene
if opts.candidate in ("C", "D"):
    allowed = ROOT / (".local-ai/triposr/output" if opts.candidate == "C" else ".local-ai/hunyuan/output")
    run = opts.run.resolve()
    if not run.is_relative_to(allowed) or run.parent.name != "master":
        raise ValueError("Expected an isolated character run")
    path = run / "model.glb"
    data = path.read_bytes()
    if sha(data) != json.loads((run / "metrics.json").read_text())["sha256"]:
        raise ValueError("Input digest mismatch")
    glb_document(data)
    for obj in scene.objects:
        if obj.type not in ("LIGHT", "CAMERA") and obj.name != "Studio cyclorama":
            obj.hide_render = True
    bpy.ops.import_scene.gltf(filepath=str(path))
    meshes = [obj for obj in bpy.context.selected_objects if obj.type == "MESH"]
    points = [obj.matrix_world @ Vector(p) for obj in meshes for p in obj.bound_box]
    lo = Vector([min(v[i] for v in points) for i in range(3)])
    hi = Vector([max(v[i] for v in points) for i in range(3)])
    from mathutils import Matrix
    factor = 1.90 / (hi.z - lo.z)
    transform = Matrix.Scale(factor, 4) @ Matrix.Translation(Vector((-(lo.x+hi.x)/2, -(lo.y+hi.y)/2, -lo.z)))
    for obj in bpy.context.selected_objects:
        if obj.parent is None:
            obj.matrix_world = transform @ obj.matrix_world
    bpy.data.objects["Studio cyclorama"].location.z = -.002

out = base / "comparison" / opts.candidate
out.mkdir(exist_ok=True, parents=True)
clay = bpy.data.materials.new("Geometry inspection")
clay.use_nodes = True
shader = clay.node_tree.nodes.get("Principled BSDF")
shader.inputs["Base Color"].default_value = (.36, .36, .36, 1)
shader.inputs["Roughness"].default_value = .72
# Direct slot assignment also works in Eevee versions without layer overrides.
for obj in scene.objects:
    if not obj.hide_render and obj.type in ("MESH", "CURVE", "FONT", "SURFACE") and obj.name != "Studio cyclorama":
        if not len(obj.material_slots):
            obj.data.materials.append(clay)
        for slot in obj.material_slots:
            slot.material = clay
scene.render.image_settings.file_format = "JPEG"
scene.render.resolution_percentage = 70
for shot in ("front", "side", "back", "face", "silk"):
    scene.camera = next(obj for obj in scene.objects if obj.type == "CAMERA" and obj.data.name == shot)
    scene.render.filepath = str(out / (shot + ".jpg"))
    bpy.ops.render.render(write_still=True)
