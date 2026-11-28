"""Build the editable formation scholar, web levels, and four Cycles inspections."""
from pathlib import Path
import sys
import bpy
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
import advisor
import workshop as kit
from bake_lod import activate, simplify, baked_receiver
from lod_mesh import batch, duplicate, triangles

root=kit.ROOT
folder=root/'docs/phase071c2b'
folder.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
advisor.build()
original=list(bpy.context.scene.objects)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'art/source/advisor.blend'),compress=True)
robe=bpy.data.objects['Travelling robe']
receiver=baked_receiver('advisor',robe,root/'art/materials/lod')
receiver.data.materials[0].name='ScholarBrocade'
hull=batch([duplicate(o) for o in original if o.name in {'Face','Travelling robe','Hanging sleeves','Hair cap','Side braid'}],'ShadowProxy')
simplify(hull,680/triangles(hull))
hull.data.materials.clear()
hull.data.materials.append(bpy.data.materials.new('ShadowHull'))
wheel=bpy.data.objects['DivinationWheel']
seals=bpy.data.objects['PaperSeals']
for level,budget in enumerate([50000,10000,3900]):
    subjects=[o for o in original if o not in [wheel,seals,robe]]+[receiver if level else robe]
    body=batch([duplicate(o) for o in subjects],'Scholar')
    orbit=duplicate(wheel)
    charms=duplicate(seals)
    # Use local origins for animation. Restore the authored names after export.
    wheel.name='Wheel source'; seals.name='Seal source'
    orbit.name='DivinationWheel'; charms.name='PaperSeals'
    from mathutils import Matrix
    orbit.data.transform(Matrix.Translation(-Vector(advisor.DISC)))
    orbit.location=advisor.DISC
    for item,share in [(body,.82),(orbit,.16),(charms,.02)]:
        simplify(item,min(1,budget*share/triangles(item)))
    activate(body)
    for item in (orbit,charms,hull):item.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(root/f'public/models/cultivation/lod/advisor-{level}.glb'),
        export_format='GLB',use_selection=True,export_yup=True,export_meshopt_compression_enable=True,
        export_meshopt_extension='EXT_meshopt_compression')
    print('Advisor LOD',level,[triangles(o) for o in [body,orbit,charms,hull]],flush=True)
    for obj in [body,orbit,charms]:bpy.data.objects.remove(obj,do_unlink=True)
    wheel.name='DivinationWheel';seals.name='PaperSeals'
for obj in (receiver,hull):bpy.data.objects.remove(obj,do_unlink=True)

scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True
scene.render.resolution_x=640;scene.render.resolution_y=680;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='JPEG'
scene.world=bpy.data.worlds.new('Ink studio');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.16,.22,.24,1)
for loc,energy,color in [((-.8,-1,1.3),35,(1,.88,.7)),((.9,-1,.6),24,(.68,.84,1)),((.4,.8,1),40,(.7,1,.96))]:
    light=bpy.data.lights.new('Silk softbox','AREA');light.energy=energy;light.size=.8;light.color=color
    obj=bpy.data.objects.new('Softbox',light);scene.collection.objects.link(obj);obj.location=loc
    obj.rotation_euler=(Vector((0,0,.4))-obj.location).to_track_quat('-Z','Y').to_euler()
cam=bpy.data.cameras.new('Study');cam.type='ORTHO'
obj=bpy.data.objects.new('Camera',cam);scene.collection.objects.link(obj);scene.camera=obj
for label,loc,target,span in [('front',(.12,-2,.66),(0,0,.36),.82),('side',(1.7,-.52,.76),(0,0,.36),.82),
    ('wheel',(.28,-1,1.46),advisor.DISC,.23),('silk',(-.48,-1,.68),(0,0,.4),.4)]:
    obj.location=loc;obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
    cam.ortho_scale=span;scene.render.filepath=str(folder/f'blender-{label}.jpg')
    bpy.ops.render.render(write_still=True)
