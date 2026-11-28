"""Inspect the saved edition in Blender, including mesh intersections at cuff level."""
import bpy,json
from pathlib import Path
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[3]
root=ROOT/'art/source/art03'
def load(path):
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
def body():
    return next(o for o in bpy.context.scene.objects if o.name.startswith('Sect master'))
def anatomy():
    obj=body()
    return (len(obj.data.vertices),len(obj.data.edges),len(obj.data.polygons),
            [b.name for b in next(o for o in bpy.context.scene.objects if o.type=='ARMATURE').data.bones])
load(ROOT/'art/source/art01/sect-master-v2.blend')
original=anatomy()
load(root/'hybrid-sect-master-portable.blend')
assert anatomy()==original
assert not any('skin-frequency' in im.name for im in bpy.data.images)
load(root/'hybrid-sect-master.blend')
assert anatomy()==original
dg=bpy.context.evaluated_depsgraph_get()
def tree(obj):
    ev=obj.evaluated_get(dg)
    me=ev.to_mesh()
    try:
        pts=[ev.matrix_world@v.co for v in me.vertices]
        polys=[p.vertices[:] for p in me.polygons]
        return BVHTree.FromPolygons(pts,polys),[ev.matrix_world@p.center for p in me.polygons]
    finally:
        ev.to_mesh_clear()
skin,_=tree(body())
report={'anatomy':original,'packed_images':[im.name for im in bpy.data.images if im.packed_file],'sleeves':[]}
for sleeve in [o for o in bpy.context.scene.objects if o.name.startswith('Lined elbow sleeve')]:
    fabric,points=tree(sleeve)
    cuff=sleeve.data.vertices[68*97:69*97]
    from mathutils import Vector
    center=sum((sleeve.matrix_world@v.co for v in cuff),Vector())/len(cuff)
    hits=fabric.overlap(skin)
    report['sleeves'].append({'object':sleeve.name,'body_intersecting_faces':len(set(i for i,j in hits)),
                              'body_intersecting_faces_within_10cm_of_cuff_center':len(set(i for i,j in hits if (points[i]-center).length<.10))})
(ROOT/'.local-ai/art03/audit.json').write_text(json.dumps(report,indent=2))
print(report)
