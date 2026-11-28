"""Rebuild the editable rider, PBR bakes, three web LODs and studio plates."""
from pathlib import Path
import sys
import bpy
sys.path.insert(0,str(Path(__file__).resolve().parent))
from workshop import ROOT
from lod_mesh import duplicate,batch,triangles
from bake_lod import activate,simplify,baked_receiver
from portrait_studio import render_portraits
from swatch import Swatches
import wind_rider as rider

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
rider.build()
models=list(bpy.context.scene.objects)
moving={key:bpy.data.objects[key] for key in ['FlyingHem','CloudSword','WindLocks']}
anchors=[]
for name,location in rider.anchors.items():
    anchor=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(anchor);anchor.location=location
    anchor.empty_display_size=.016;anchors.append(anchor)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/source/rider.blend'),compress=True)
receiver=baked_receiver('rider',moving['FlyingHem'],ROOT/'art/materials/lod')
receiver.data.materials[0].name='WindBrocade'
shadow=batch([duplicate(o) for o in models if o.name in ['FlyingHem','Torso','Face','Sleeves','CloudSword','Boots']],'ShadowProxy')
simplify(shadow,600/triangles(shadow))
shadow.data.materials.clear();shadow.data.materials.append(bpy.data.materials.new('ShadowHull'))
palette=Swatches(rider.pigments)
for name,original in moving.items():original.name=name+' source'
for level,budget in enumerate([39000,7300,2420]):
    body=batch([duplicate(o) for o in models if o not in moving.values()],'WindRider')
    parts=[body]
    for name,source in moving.items():
        node=duplicate(receiver if level and name=='FlyingHem' else source);node.name=name
        parts.append(node)
    for part,weight in zip(parts,[.62,.23,.055,.095]):
        simplify(part,budget*weight/triangles(part));palette.apply(part)
    blade=parts[2]
    for slot in blade.material_slots:
        if slot.material==palette.material:
            tinted=bpy.data.materials.get('WindBlade') or palette.material.copy()
            tinted.name='WindBlade';slot.material=tinted
    activate(body)
    for o in parts[1:]+anchors+[shadow]:o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/f'public/models/cultivation/lod/rider-{level}.glb'),export_format='GLB',
        use_selection=True,export_yup=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
    for o in parts:bpy.data.objects.remove(o,do_unlink=True)
for o in [receiver,shadow]:bpy.data.objects.remove(o,do_unlink=True)
folder=ROOT/'docs/phase071c2e';folder.mkdir(exist_ok=True)
render_portraits(folder,[('front',(.12,-2,.83),(0,0,.39),.94),('side',(1.6,-.3,.69),(0,0,.39),.9),
    ('back',(-.45,1.8,.85),(0,0,.39),.92),('stance',(.38,-1,.48),(0,0,.23),.63),
    ('blade',(.24,-.86,.8),(0,0,.10),.80),('silk',(-.43,-1,.76),(0,0,.51),.44)])
