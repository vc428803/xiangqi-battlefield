"""Compile the travelling cultivator, preserving editable surfaces in the source blend."""
from pathlib import Path
import sys
import bpy
sys.path.insert(0,str(Path(__file__).resolve().parent))
import wanderer
from workshop import ROOT
from bake_lod import activate, simplify, baked_receiver
from lod_mesh import batch, duplicate, triangles
from swatch import Swatches
from portrait_studio import render_portraits

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
wanderer.build()
original=list(bpy.context.scene.objects)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/source/wanderer.blend'),compress=True)
cloth=bpy.data.objects['Split coat']
receiver=baked_receiver('wanderer',cloth,ROOT/'art/materials/lod')
receiver.data.materials[0].name='HempBrocade'
hull=batch([duplicate(o) for o in original if o.name in {'Split coat','Jacket','Woven hat','Leg wraps','Work sleeves','Face'}],'ShadowProxy')
simplify(hull,495/triangles(hull))
hull.data.materials.clear()
hull.data.materials.append(bpy.data.materials.new('ShadowHull'))
palette=Swatches(wanderer.pigments)
for level,budget in enumerate([41000,6500,2350]):
    pieces=[duplicate(o) for o in original if o!=cloth]+[duplicate(receiver if level else cloth)]
    surface=batch(pieces,'Wayfarer')
    simplify(surface,budget/triangles(surface))
    palette.apply(surface)
    activate(surface);hull.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/f'public/models/cultivation/lod/wanderer-{level}.glb'),
        export_format='GLB',use_selection=True,export_yup=True,export_meshopt_compression_enable=True,
        export_meshopt_extension='EXT_meshopt_compression')
    bpy.data.objects.remove(surface,do_unlink=True)
for obj in [receiver,hull]:bpy.data.objects.remove(obj,do_unlink=True)
render_portraits(ROOT/'docs/phase071c2c',[('front',(.19,-2,.78),(0,0,.365),.82),
    ('side',(1.8,-.62,.72),(0,0,.365),.82),('hat',(.5,-1,1.16),(0,0,.63),.36),
    ('cloth',(.48,-1,.62),(.025,0,.33),.5)])
