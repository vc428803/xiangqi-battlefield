"""Blender background script. Compare a verified GLB against the saved portrait atelier."""
import argparse
import html
import json
import math
import os
from pathlib import Path
import sys

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from formats import glb_document, sha
from meshy import ROOT, RUN

args=argparse.ArgumentParser()
args.add_argument("--fixture",action="store_true",help="Offline comparison using existing low-detail master")
args.add_argument("--triposr-run",type=Path,help="Local TripoSR output directory containing metrics.json")
args.add_argument("--yaw",type=float,default=0,help="Degrees around vertical to align the character's front")
opt=args.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
if bpy.context.preferences.filepaths.use_scripts_auto_execute:
    raise ValueError("Launch with --factory-startup --disable-autoexec")
source=ROOT/"public/models/cultivation/lod/master-2.glb" if opt.fixture else RUN/"master.glb"
if opt.triposr_run:
    local_run=opt.triposr_run.resolve()
    if opt.fixture or not local_run.is_relative_to((ROOT/".local-ai/triposr/output").resolve()):
        raise ValueError("Expected a local TripoSR run")
    source=local_run/"model.glb"
data=source.read_bytes()
digest=sha(data)
if not opt.fixture:
    expected=(json.loads((local_run/"metrics.json").read_text())["sha256"] if opt.triposr_run
              else json.loads((RUN/"task.json").read_text())["files"]["master.glb"]["sha256"])
    if digest!=expected:
        raise ValueError("Unexpected input SHA-256")
doc=glb_document(data)
if doc.get("cameras") or "KHR_lights_punctual" in doc.get("extensionsUsed",[]):
    raise ValueError("Character assets must not import lights or cameras")
output=RUN/("offline-review" if opt.fixture else "review")
if opt.triposr_run:
    output=local_run/"review"
output.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/"art/source/art01/sect-master-v2.blend"),use_scripts=False,load_ui=False)
scene=bpy.context.scene
for ob in scene.objects:
    if ob.type in {"MESH","CURVE","FONT","SURFACE","VOLUME"} and ob.name!="Studio cyclorama":
        ob.hide_render=True
before=set(bpy.data.objects)
if bpy.ops.import_scene.gltf(filepath=str(source))!={"FINISHED"}:
    raise ValueError("glTF import failed")
imported=set(bpy.data.objects)-before
root=bpy.data.objects.new("Candidate placement",None)
scene.collection.objects.link(root)
for ob in imported:
    if not ob.parent:ob.parent=root
root.rotation_euler.z=math.radians(opt.yaw)
bpy.context.view_layer.update()
meshes=sorted((ob for ob in imported if ob.type=="MESH"),key=lambda ob:ob.name)
visible=[ob for ob in meshes if ob.name.split(".")[0]!="ShadowProxy"]
for ob in set(meshes)-set(visible):ob.hide_render=True
points=[ob.matrix_world@Vector(p) for ob in visible for p in ob.bound_box]
lo=Vector([min(p[i] for p in points) for i in range(3)])
hi=Vector([max(p[i] for p in points) for i in range(3)])
if hi.z-lo.z<1e-6:raise ValueError("Flat or empty character")
scale=1.90/(hi.z-lo.z)
root.scale=(scale,)*3
root.location=Vector((-(lo.x+hi.x)/2,-(lo.y+hi.y)/2,-lo.z))*scale
# The reference pedestal top is at foot level. The standalone candidate has no pedestal.
bpy.data.objects["Studio cyclorama"].location.z=-.002
bpy.context.view_layer.update()

report={"fixture":opt.fixture,"sha256":digest,"yaw":opt.yaw,"objects":[],"materials":[],
        "images":[{"name":im.get("name"),"mime":im.get("mimeType"),"embedded":"bufferView" in im} for im in doc.get("images",[])],
        "separability":"Connected islands and material slots are structural evidence only. Inspect hair, sleeve and body boundaries in the review."}
for ob in meshes:
    bm=bmesh.new()
    try:
        bm.from_mesh(ob.data)
        remaining=set(bm.verts)
        islands=0
        while remaining:
            stack=[remaining.pop()]
            islands+=1
            while stack:
                v=stack.pop()
                for edge in v.link_edges:
                    other=edge.other_vert(v)
                    if other in remaining:
                        remaining.remove(other)
                        stack.append(other)
        report["objects"].append(dict(name=ob.name,faces=len(bm.faces),vertices=len(bm.verts),
            nonmanifold_edges=sum(not e.is_manifold for e in bm.edges),loose_vertices=sum(not v.link_edges for v in bm.verts),
            degenerate_faces=sum(f.calc_area()<1e-14 for f in bm.faces),connected_islands=islands,
            materials=[s.material.name if s.material else None for s in ob.material_slots],uv_layers=len(ob.data.uv_layers)))
    finally:bm.free()
for m in doc.get("materials",[]):
    pbr=m.get("pbrMetallicRoughness",{})
    report["materials"].append(dict(name=m.get("name"),color_map="baseColorTexture" in pbr,
        orm_map="metallicRoughnessTexture" in pbr,normal_map="normalTexture" in m))
(output/"inspection.json").write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding="utf8")
cams={ob.data.name:ob for ob in scene.objects if ob.type=="CAMERA"}
def shoot(name,cam,percent=100):
    scene.camera=cams[cam]
    scene.render.resolution_percentage=percent
    scene.render.filepath=str(output/(name+".jpg"))
    bpy.ops.render.render(write_still=True)

for name in ["front","side","back","face","silk"]:
    shoot(name,name)
shoot("distance","Board silhouette",20)
if opt.triposr_run and local_run.parent.name=="master":
    for name,base,height,width in [("hair","back",1.48,.94),("hem","front",.40,1.0)]:
        camera=cams[base].copy()
        camera.data=camera.data.copy()
        scene.collection.objects.link(camera)
        target=Vector((0,0,height))
        direction=camera.rotation_euler.to_matrix()@Vector((0,0,-1))
        camera.location=target-direction*3
        camera.data.ortho_scale=width
        cams[name]=camera
        shoot(name,name)
# Fit both hand studies to the A-pose silhouette; also render fixed baseline wrist cameras.
for name,sign,base in [("right",-1,"Casting hand"),("left",1,"Resting hand")]:
    shoot(name,base)
    sample=[ob.matrix_world@v.co for ob in visible for v in ob.data.vertices
            if .60<(ob.matrix_world@v.co).z<1.35]
    if sample:
        point=max(sample,key=lambda p:sign*p.x)
        camera=cams[base].copy();camera.data=camera.data.copy();scene.collection.objects.link(camera)
        camera.location=point+Vector((sign*.4,-1.7,.25))
        camera.rotation_euler=(point-camera.location).to_track_quat('-Z','Y').to_euler()
        camera.data.ortho_scale=.48
        cams[name]=camera
        shoot(name+"-detail",name)
clay=bpy.data.materials.new("Neutral inspection clay")
clay.diffuse_color=(.36,.36,.36,1)
bpy.context.view_layer.material_override=clay
shoot("gray","front");shoot("gray-face","face")
bpy.context.view_layer.material_override=None
key=bpy.data.objects["Softbox"]
key.location.x*=-1
key.rotation_euler=(Vector((0,0,1.22))-key.location).to_track_quat('-Z','Y').to_euler()
shoot("relit","silk")
rows=[]
for name in ("front","side","back","face","silk","right","left","distance"):
    first=ROOT/("docs/art01/"+name+".jpg" if name in ("front","side","back","face","silk") else "docs/art01_1/v1-"+name+".jpg")
    files=[first,ROOT/("docs/art01_1/v2-"+name+".jpg"),output/(name+".jpg")]
    if opt.triposr_run and local_run.parent.name=="master" and name in ("front","side","back"):
        files.append(ROOT/"art/reference/art02/sect-master"/(name+".png"))
    rows.append("<tr><th>"+name+"</th>"+''.join('<td><img width="240" src="'+html.escape(os.path.relpath(p,output).replace(os.sep,'/'))+'"></td>' for p in files)+"</tr>")
(output/"comparison.html").write_text('<meta charset="utf-8"><title>Portrait review</title><h1>'+
    ('離線舊模型測試' if opt.fixture else '模型驗收')+'</h1><table><tr><th>鏡位</th><th>Art01</th><th>Art01.1</th><th>候選</th>'+
    ('<th>原創參考</th>' if opt.triposr_run and local_run.parent.name=="master" else '')+'</tr>'+''.join(rows)+'</table>',encoding="utf8")
