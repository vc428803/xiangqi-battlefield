"""Frozen studio silhouettes for the development-only game preview, from public editions."""
import bpy, sys
from pathlib import Path
from mathutils import Vector
from collections import defaultdict
root = Path(__file__).resolve().parents[3]
out = root / "fixtures/art03_1-local"
out.mkdir(exist_ok=True, parents=True)
sources = {"b":"art/source/art01/sect-master-v2.blend","c":"art/source/art03/hybrid-sect-master-portable.blend","d":"art/source/art03_1/sect-master-vi-portable.blend"}
gallery = "--gallery" in sys.argv
if gallery:
    sources = {"d-gallery": sources["d"]}
for version, path in sources.items():
    bpy.ops.wm.open_mainfile(filepath=str(root/path), load_ui=False, use_scripts=False)
    assert not any("skin-frequency" in image.name for image in bpy.data.images)
    original = list(bpy.context.scene.objects)
    mats = {}
    def flatten(mat):
        if mat.name in mats:return mats[mat.name]
        clean = bpy.data.materials.new("Preview "+mat.name)
        p = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
        clean.use_nodes=True
        node=clean.node_tree.nodes.get("Principled BSDF")
        if p:
            for key in ("Base Color","Metallic","Roughness"):
                node.inputs[key].default_value=p.inputs[key].default_value
            if p.inputs["Base Color"].is_linked:
                previous=p.inputs["Base Color"].links[0].from_node
                if previous.type=="VALTORGB":
                    node.inputs["Base Color"].default_value=previous.color_ramp.elements[0].color
        else:node.inputs["Base Color"].default_value=mat.diffuse_color
        mats[mat.name]=clean
        return clean
    groups=defaultdict(list)
    scene=bpy.context.scene
    for obj in original:
        if obj.type not in ("MESH","CURVE") or obj.hide_render or "cyclorama" in obj.name.lower():continue
        if max((obj.matrix_world@Vector(c)).z for c in obj.bound_box)<.035:continue
        if max(obj.dimensions)>3:continue
        if obj.type=="CURVE":
            data=obj.data
            data.bevel_resolution=0;data.resolution_u=2
            if len(data.splines)>40:
                for i in reversed(range(len(data.splines))):
                    if i%(2 if gallery else 5):data.splines.remove(data.splines[i])
        for mod in obj.modifiers:
            if mod.type=="SUBSURF":mod.levels=1 if gallery else 0
    dg=bpy.context.evaluated_depsgraph_get()
    for obj in original:
        if obj.type not in ("MESH","CURVE") or obj.hide_render or "cyclorama" in obj.name.lower():continue
        if max((obj.matrix_world@Vector(c)).z for c in obj.bound_box)<.035 or max(obj.dimensions)>3:continue
        mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
        if not mesh.polygons:continue
        for i,mat in enumerate(mesh.materials):
            if mat:mesh.materials[i]=flatten(mat)
        mesh.transform(obj.matrix_world)
        copy=bpy.data.objects.new("Review "+obj.name,mesh)
        scene.collection.objects.link(copy)
        groups[tuple(m.name if m else "" for m in mesh.materials)].append(copy)
    bpy.ops.object.select_all(action="DESELECT")
    merged=[]
    for group in groups.values():
        for o in group:o.select_set(True)
        bpy.context.view_layer.objects.active=group[0]
        if len(group)>1:bpy.ops.object.join()
        merged.append(group[0])
        group[0].select_set(False)
    for o in merged:o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/(version+".glb")),use_selection=True,export_animations=False,export_skins=False,export_morph=False)
