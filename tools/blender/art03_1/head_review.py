"""Review local head reconstruction without using its projected color texture."""
import bpy,hashlib,json
from pathlib import Path
from mathutils import Vector,Matrix
root=Path(__file__).resolve().parents[3]
out=root/'.local-ai/art03_1'
record=max((root/'.local-ai/triposr/output/head-study').glob('*/metrics.json'),key=lambda p:p.stat().st_mtime)
model=record.with_name('model.glb')
assert hashlib.sha256(model.read_bytes()).hexdigest()==json.loads(record.read_text())['sha256']
bpy.ops.wm.open_mainfile(filepath=str(root/'art/source/art03/hybrid-sect-master-portable.blend'),load_ui=False,use_scripts=False)
scene=bpy.context.scene
cam=next(o for o in scene.objects if o.type=='CAMERA' and o.data.name=='face')
clay=bpy.data.materials.new('Neutral clay');clay.use_nodes=True
p=clay.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.19,.19,.19,1);p.inputs['Roughness'].default_value=.78
scene.render.resolution_percentage=62
scene.camera=cam
scene.view_settings.exposure-=.65
bpy.context.view_layer.material_override=clay
center=Vector((0,-.045,1.65))
def render(series):
    for name,offset in [('front',(0,-2,.02)),('side',(1.9,-.15,.04))]:
        cam.location=center+Vector(offset);cam.rotation_euler=(-Vector(offset)).to_track_quat('-Z','Y').to_euler()
        cam.data.ortho_scale=.43
        scene.render.filepath=str(out/(series+'-'+name+'.jpg'));bpy.ops.render.render(write_still=True)
render('body-head')
for obj in scene.objects:
    if obj.type not in ('LIGHT','CAMERA') and obj.name!='Studio cyclorama':obj.hide_render=True
bpy.ops.import_scene.gltf(filepath=str(model))
items=list(bpy.context.selected_objects)
bounds=[o.matrix_world@Vector(p) for o in items if o.type=='MESH' for p in o.bound_box]
lo=Vector([min(p[i] for p in bounds) for i in range(3)])
hi=Vector([max(p[i] for p in bounds) for i in range(3)])
factor=.37/(hi.z-lo.z)
xf=Matrix.Translation(center)@Matrix.Scale(factor,4)@Matrix.Translation(-(lo+hi)/2)
for o in items:
    if o.parent is None:o.matrix_world=xf@o.matrix_world
render('triposr-head')
