"""Build v5 from the saved Art01.1 atelier and render inspection plates offline."""
import sys
from pathlib import Path
import bpy
from mathutils import Vector
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here),str(here.parent/'art01')]
from studio import ROOT,M,layer
from portrait import refine_face, skin_study
from tailoring import weave, jacquard, sashes
from finishes import groom,surfaces,jade_and_crown

if bpy.context.preferences.filepaths.use_scripts_auto_execute:
    raise RuntimeError("Launch Blender with --disable-autoexec")
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'art/source/art01/sect-master-v2.blend'),load_ui=False,use_scripts=False)
scene=bpy.context.scene
M.update({m.name:m for m in bpy.data.materials})
body=next(o for o in scene.objects if o.name.startswith('Sect master'))
layer('09 | Art03 portrait and grooming')
refine_face(body)
groom()
layer('10 | Fitted textiles')
weave()
layer('11 | Pierced jade and goldwork')
jade_and_crown()
surfaces()
jacquard()
sashes()
scene['Derivative']='Art03 Hybrid Sect Master. Anatomical corrective, beard groom, fitted sleeves, stole, apron and goldwork. '+scene['Attribution']
cams={o.data.name:o for o in scene.objects if o.type=='CAMERA'}
cam=cams['front'].copy();cam.data=cam.data.copy();scene.collection.objects.link(cam)
cam.name='Three-quarter atelier view';cam.location=(2.5,-3.6,1.65)
cam.rotation_euler=(Vector((-.05,0,.92))-cam.location).to_track_quat('-Z','Y').to_euler()
cams['three-quarter']=cam
# Center hand studies on the posed finger cage, independent of the old wrist cameras.
for side,angle in [('right',(-.64,-1.6,.45)),('left',(.70,-1.5,.20))]:
    from mathutils import Matrix
    from statistics import median
    rig=next(o for o in scene.objects if o.type=='ARMATURE')
    name='Fore.R' if side=='right' else 'Fore.L'
    transform=rig.pose.bones[name].matrix @ rig.data.bones[name].matrix_local.inverted()
    group=body.vertex_groups['Art03 | '+side+' hand']
    full=body.data.shape_keys.key_blocks['Mature face and articulation']
    pts=[transform@full.data[v.index].co for v in body.data.vertices if any(g.group==group.index for g in v.groups)]
    center=Vector(tuple(median(p[i] for p in pts) for i in range(3)))
    camera=cams['Casting hand' if side=='right' else 'Resting hand'].copy()
    camera.data=camera.data.copy();scene.collection.objects.link(camera)
    camera.location=center+Vector(angle);camera.rotation_euler=(center-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale=.36;cams[side+'-fingers']=camera
scene.camera=cams['front'];scene.render.filepath='//portrait.jpg'
bpy.context.preferences.filepaths.save_version=0
out=ROOT/'art/source/art03';out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'hybrid-sect-master-portable.blend'),compress=True)
if '--portable-only' in sys.argv:
    sys.exit(0)
# Only the local review edition embeds the de-lit detail derived from the private study.
skin_study(body)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'hybrid-sect-master.blend'),compress=True)
if '--build-only' in sys.argv:
    sys.exit(0)
shots=ROOT/'docs/art03';shots.mkdir(parents=True,exist_ok=True)
def shoot(name,cam,scale=100):
    scene.camera=cams[cam];scene.render.resolution_percentage=scale
    scene.render.filepath=str(shots/(name+'.jpg'))
    bpy.ops.render.render(write_still=True)
for name,view in [('face','face'),('front','front'),('three-quarter','three-quarter'),('side','side'),('back','back'),('hair','Occipital groom'),('casting-hand','right-fingers'),('resting-hand','left-fingers'),('fabric','silk'),('shoulder','Shoulder study')]:
    shoot(name,view)
shoot('board','Board silhouette',24)
key=bpy.data.objects['Softbox'];loc=key.location.copy();rot=key.rotation_euler.copy()
key.location.x*=-1
key.rotation_euler=(Vector((0,0,1.22))-key.location).to_track_quat('-Z','Y').to_euler()
shoot('relit','three-quarter')
key.location=loc;key.rotation_euler=rot
clay=bpy.data.materials.new('Inspection clay')
clay.use_nodes=True
shader=clay.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value=(.36,.36,.36,1);shader.inputs['Roughness'].default_value=.72
for obj in scene.objects:
    if not obj.hide_render and obj.type in ('MESH','CURVE','FONT','SURFACE') and obj.name!='Studio cyclorama':
        for slot in obj.material_slots:slot.material=clay
for name in ('front','side','back','face','silk'):shoot('clay-'+name,name,70)
