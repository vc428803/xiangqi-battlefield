"""Run from the project root with Blender --background --factory-startup --disable-autoexec -P."""
import sys
from pathlib import Path
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here),str(here.parent/'art01')]
from studio import *
from portrait import sculpt, eyelids, new_rotations, Matrix, radians
from groom import groom
from refine import robes, finishes
from anatomy import smooth

folder=ROOT/'docs/art01_1'
folder.mkdir(exist_ok=True)
baseline=ROOT/'art/source/art01/sect-master.blend'
bpy.ops.wm.open_mainfile(filepath=str(baseline),load_ui=False,use_scripts=False)
scene=bpy.context.scene
def camera(name,loc,target,span):
    cam=bpy.data.cameras.new(name);cam.type='ORTHO';cam.ortho_scale=span
    ob=bpy.data.objects.new(name,cam);scene.collection.objects.link(ob);ob.location=loc
    ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
    return ob
extra={
    'hair':camera('Occipital groom',(.74,1.8,1.83),(0,.08,1.51),.90),
    'hands':camera('Gesture study',(.12,-2.8,1.92),(-.065,-.05,1.30),1.76),
    'right':camera('Casting hand',(-.70,-1.8,1.92),(-.66,-.14,1.43),.56),
    'left':camera('Resting hand',(1.2,-1.7,1.4),(.55,-.11,1.02),.66),
    'sleeve':camera('Shoulder study',(-.72,-2.5,1.76),(-.22,0,1.35),1.06),
    'halo':camera('Crown and halo',(.68,-2,1.78),(0,.04,1.69),.68),
    'distance':camera('Board silhouette',(.2,-4,3.6),(0,0,.9),3.2)}
original={k:next(o for o in scene.objects if o.type=='CAMERA' and o.data.name==k) for k in ['front','side','back','face','silk','regalia']}
def shoot(cam,file,small=False):
    scene.camera=cam;scene.render.resolution_percentage=20 if small else 100
    scene.render.filepath=str(folder/(file+'.jpg'));bpy.ops.render.render(write_still=True)

for k,cam in extra.items():
    if '--reuse-baseline' not in sys.argv or not (folder/('v1-'+k+'.jpg')).exists():
        shoot(cam,'v1-'+k,k=='distance')

M.update({m.name:m for m in bpy.data.materials})
body=next(o for o in scene.objects if o.name.startswith('Sect master'))
rig=next(o for o in scene.objects if o.type=='ARMATURE')
key=sculpt(body)
for s,side in [(-1,'R'),(1,'L')]:
    for prefix,rotation in zip(['Upper.','Fore.'],new_rotations(s)):
        pb=rig.pose.bones[prefix+side];basis=pb.bone.matrix_local.to_3x3()
        pb.rotation_quaternion=(basis.inverted()@rotation@basis).to_quaternion()
bpy.context.view_layer.update()
layer('06 • Portrait details')
eyelids(body)
for o in list(scene.objects):
    if o.name.startswith(('Brushed hairline','Combed scalp','Silk hair tress','Tress strands','Tapered temple')):bpy.data.objects.remove(o,do_unlink=True)
layer('07 • Hand-combed guides')
groom()
# Head turn includes the fitted hair, facial accessories and facial skin.
pivot=Vector((0,-.025,1.535))
turn=Matrix.Rotation(radians(-9),3,'Z')@Matrix.Rotation(radians(3),3,'X')
head_transform=Matrix.Translation(pivot)@turn.to_4x4()@Matrix.Translation(-pivot)
bpy.context.view_layer.update()
for pt in key.data:
    p=pt.co.copy()
    if p.z>1.51:pt.co=p.lerp(pivot+turn@(p-pivot),smooth((p.z-1.51)/.085))
for ob in list(scene.objects):
    group=ob.users_collection[0].name
    if group.startswith(('03','06','07')) or (group.startswith('01') and ob not in [body,rig]):
        ob.matrix_world=head_transform@ob.matrix_world
layer('08 • Tailoring and chasing')
robes();finishes()
scene.camera=original['front'];scene.render.resolution_percentage=100
scene['Derivative']='Art01.1 – revised face, hands, pose, hair groom, textiles and regalia. '+scene['Attribution']
scene.render.filepath='//portrait.jpg'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(baseline.with_name('sect-master-v2.blend')),compress=True)
for k,cam in {**original,**extra}.items():shoot(cam,'v2-'+k,k=='distance')
clay=bpy.data.materials.new('Neutral sculpt clay');clay.diffuse_color=(.36,.36,.36,1);clay.use_nodes=True
p=clay.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.36,.36,.36,1);p.inputs['Roughness'].default_value=.74
bpy.context.view_layer.material_override=clay
shoot(original['front'],'clay-full');shoot(original['face'],'clay-face')
