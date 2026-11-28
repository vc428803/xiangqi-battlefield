"""Build two independent sixth editions. Review images always stay local."""
import bpy,sys,json
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
here=Path(__file__).resolve().parent;sys.path.insert(0,str(here))
from cloth import settle
from portrait import portrait
root=here.parents[2];tmp=root/'.local-ai/art03_1';out=root/'art/source/art03_1';shots=root/'docs/art03_1'
for folder in (tmp,out,shots):folder.mkdir(parents=True,exist_ok=True)
if bpy.context.preferences.filepaths.use_scripts_auto_execute:raise RuntimeError('Disable autoexec')
def audit():
    scene=bpy.context.scene;dg=bpy.context.evaluated_depsgraph_get()
    def surface(o):
        ev=o.evaluated_get(dg);me=ev.to_mesh()
        try:return BVHTree.FromPolygons([ev.matrix_world@v.co for v in me.vertices],[p.vertices[:] for p in me.polygons]),[ev.matrix_world@p.center for p in me.polygons]
        finally:ev.to_mesh_clear()
    skin,_=surface(next(o for o in scene.objects if o.name.startswith('Sect master')))
    result={}
    for o in scene.objects:
        if not o.name.startswith('Lined elbow sleeve'):continue
        fabric,points=surface(o);indices={i for i,j in fabric.overlap(skin)}
        center=sum((o.matrix_world@v.co for v in o.data.vertices[68*97:69*97]),Vector())/97
        result[o.name]=[len(indices),sum((points[i]-center).length<.10 for i in indices)]
    return result
editions=('-portable',) if '--portable-only' in sys.argv else ('-portable','')
for suffix in editions:
    src=root/'art/source/art03'/('hybrid-sect-master'+suffix+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(src),load_ui=False,use_scripts=False)
    if suffix:
        assert not any('skin-frequency' in im.name for im in bpy.data.images)
        before=audit()
    settle(tmp);portrait()
    scene=bpy.context.scene
    scene['Derivative']='Art03.1: simulated garment rest pose, eye, grooming and material corrections. '+scene['Attribution']
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/('sect-master-vi'+suffix+'.blend')),compress=True)
    if suffix:(tmp/'audit.json').write_text(json.dumps(dict(before=before,after=audit(),images=[im.name for im in bpy.data.images if im.packed_file]),indent=2))
cams={o.data.name:o for o in scene.objects if o.type=='CAMERA'}
def shoot(name,cam,scale=85):
    scene.camera=cams[cam];scene.render.resolution_percentage=scale
    scene.render.filepath=str(shots/(name+'.jpg'));bpy.ops.render.render(write_still=True)
for name,cam in [('front','front'),('side','side'),('back','back'),('face','face'),('sleeve','Shoulder study'),('hands','Casting hand.001'),('left-hand','Resting hand.001')]:
    shoot(name,cam)
clay=bpy.data.materials.new('VI inspection clay');clay.use_nodes=True
p=clay.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.36,.36,.36,1);p.inputs['Roughness'].default_value=.72
bpy.context.view_layer.material_override=clay
shoot('clay','front');shoot('clay-face','face')

bpy.context.view_layer.material_override=None
for ob in scene.objects:
    if ob.type=='LIGHT':ob.data.color=(1,1,1)
shoot('neutral','front')
