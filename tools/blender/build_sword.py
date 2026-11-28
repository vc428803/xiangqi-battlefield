"""Rebuild the sword cultivator and independently pivoted flight nodes."""
from pathlib import Path
import sys
import bpy
from mathutils import Matrix,Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
import sword_artist as artist
from workshop import ROOT
from bake_lod import activate,simplify,baked_receiver
from lod_mesh import batch,duplicate,triangles
from swatch import Swatches
from portrait_studio import render_portraits

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
artist.build()
source=list(bpy.context.scene.objects)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/source/sword.blend'),compress=True)
robe=bpy.data.objects['Sword robe']
receiver=baked_receiver('sword',robe,ROOT/'art/materials/lod')
receiver.data.materials[0].name='BladeBrocade'
shadow=batch([duplicate(o) for o in source if o.name in {'Sword robe','Jacket','Face','Hair','Sleeves','Boots','Ribbon hair'}],'ShadowProxy')
simplify(shadow,690/triangles(shadow))
shadow.data.materials.clear();shadow.data.materials.append(bpy.data.materials.new('ShadowHull'))
palette=Swatches(artist.pigments)
flights={name:bpy.data.objects[name] for name in artist.anchors}
for name,obj in flights.items():obj.name=name+' source'
for level,budget in enumerate([46000,8600,2850]):
    surface=batch([duplicate(o) for o in source if o not in flights.values() and o!=robe]+
                  [duplicate(receiver if level else robe)],'SwordBody')
    items=[surface]
    for name,original in flights.items():
        blade=duplicate(original);blade.name=name
        pivot=Vector(artist.anchors[name])
        blade.data.transform(Matrix.Translation(-pivot));blade.location=pivot
        items.append(blade)
    for obj,fraction in zip(items,[.89,.055,.055]):
        simplify(obj,min(1,budget*fraction/triangles(obj)))
        palette.apply(obj)
    activate(surface)
    for obj in items[1:]+[shadow]:obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/f'public/models/cultivation/lod/sword-{level}.glb'),export_format='GLB',
        use_selection=True,export_yup=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
    for obj in items:bpy.data.objects.remove(obj,do_unlink=True)
for obj in [receiver,shadow]:bpy.data.objects.remove(obj,do_unlink=True)
render_portraits(ROOT/'docs/phase071c2d',[('front',(.12,-2,.78),(0,0,.40),.91),
    ('side',(1.6,-.51,.71),(0,0,.40),.91),('back',(-.3,1.8,.79),(0,0,.40),.91),
    ('brocade',(-.36,-1,.72),(0,0,.53),.35),('case',(.35,1,.85),(0,.07,.58),.49)])
