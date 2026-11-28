"""Create preview-only LODs. All source files are opened read-only and never saved."""
import bpy,sys,json,math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from groom import ROOT,WORK,guides,groom
from atlas import activate,atlas,finish
from mathutils import Matrix

WORK.mkdir(parents=True,exist_ok=True)
OUT=ROOT/'fixtures/art033/lod'
OUT.mkdir(parents=True,exist_ok=True)
curves=guides()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'fixtures/art03_1-local/d-gallery.glb'))
high=[o for o in bpy.context.scene.objects if o.type=='MESH']
def classify(o):
    m=o.data.materials[0].name.removeprefix('Preview ')
    if 'Anatomical' in o.data.name or m in ('Skin','Sclera','Iris','Pupil','Lip','Warm dermal recess') or 'Sphere' in o.data.name and m=='Hair' or 'Amber ray' in m:return 'face'
    if any(w in m.lower() for w in ('hair','strand','beard')):return 'groom'
    if m in ('Garnet','Oxide silk'):return 'silk'
    if m in ('Ivory','Leather'):return 'robe'
    if m in ('Champagne thread','Honey binding','Thread'):return 'stitch'
    return 'regalia'
# Keep thread detail in the color/normal atlas. Preserve structural metal and jade.
groups=['face','groom','silk','robe','stitch','regalia']
# Per-component triangle targets; embroidery largely transfers to cloth; budgets follow screen size.
budgets=[[28800,16900,16000,14800,4700,11400],[5000,2350,3700,3150,420,2580],[1580,640,1000,920,70,820]]
def count(o):
    o.data.calc_loop_triangles();return len(o.data.loop_triangles)
def reduce(o,target):
    n=count(o)
    if n<=target:return
    activate(o);mod=o.modifiers.new('Feature-weighted surface reduction','DECIMATE');mod.ratio=max(.0001,target/n)
    bpy.ops.object.modifier_apply(modifier=mod.name)
def join(obs,name):
    activate(obs[0])
    for o in obs:o.select_set(True)
    if len(obs)>1:bpy.ops.object.join()
    obs[0].name=name;return obs[0]
# The sixth preview renders its GLB material factors without vertex-colour multiplication.
# Blender's importer connects COLOR_0 automatically; reproducing that would blacken the skin.
import struct
raw=(ROOT/'fixtures/art03_1-local/d-gallery.glb').read_bytes()
manifest=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
for entry in manifest['materials']:
    mat=bpy.data.materials.get(entry['name'])
    if mat and mat.use_nodes:
        base=mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color']
        for link in list(base.links):mat.node_tree.links.remove(link)
        base.default_value=entry.get('pbrMetallicRoughness',{}).get('baseColorFactor',[1,1,1,1])
del raw
parts={g:[] for g in groups}
for o in high:
    # Normalize source transforms before fusing or projecting surfaces.
    o.data.transform(o.matrix_world);o.parent=None;o.matrix_world=Matrix.Identity(4)
    g=classify(o)
    if g=='groom' and ('strand' in o.data.materials[0].name.lower() or o.data.materials[0].name=='Preview Ink hair'):continue
    dup=o.copy();dup.data=o.data.copy();bpy.context.collection.objects.link(dup);parts[g].append(dup)
cap=groom(curves);cap.data.materials.append(next(o.data.materials[0] for o in high if o.data.materials[0].name=='Preview Ink hair'));parts['groom'].append(cap)
# Use neutral cloth in the atlas; the existing FactionSilk renderer supplies the red/black dye.
for o in high:
    if classify(o)=='silk':
        for mat in o.data.materials:
            p=mat.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.78,.72,.65,1)
            if o.data.uv_layers.get('TEXCOORD_1') or len(o.data.uv_layers)>1:
                tree=mat.node_tree;tx=tree.nodes.new('ShaderNodeTexImage');tx.image=bpy.data.images.load(str(ROOT/'art/source/art03/court-brocade.png'),check_existing=True)
                uv=tree.nodes.new('ShaderNodeUVMap');uv.uv_map=o.data.uv_layers[-1].name;tree.links.new(uv.outputs[0],tx.inputs[0])
                mix=tree.nodes.new('ShaderNodeMixRGB');mix.inputs[1].default_value=(.68,.63,.59,1);mix.inputs[2].default_value=(1,.87,.55,1)
                tree.links.new(tx.outputs[0],mix.inputs[0]);tree.links.new(mix.outputs[0],p.inputs['Base Color'])
reduced=[]
for i,g in enumerate(groups):
    o=join(parts[g],g);reduce(o,budgets[0][i]);reduced.append(o)
    vg=o.vertex_groups.new(name=g);vg.add(list(range(len(o.data.vertices))),1,'REPLACE')
receiver=join(reduced,'Visible')
# Retain component IDs across atlas unwrapping and subsequent face separation.
mesh=receiver.data
# Some source materials have the same IDs in different components; persist per-face tags.
tags=mesh.attributes.new('part','INT','FACE')
for p in mesh.polygons:
    tags.data[p.index].value=next(groups.index(receiver.vertex_groups[k.group].name) for k in mesh.vertices[p.vertices[0]].groups if receiver.vertex_groups[k.group].name in groups)
# Store the clean portable portrait's per-corner complexion. Tiny facial islands
# otherwise sample the atlas gutter at eyelids, nostrils and finger creases.
while mesh.color_attributes:mesh.color_attributes.remove(mesh.color_attributes[0])
tone=mesh.color_attributes.new(name='Complexion',type='FLOAT_COLOR',domain='CORNER')
palette=[m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value[:] for m in mesh.materials]
for polygon in mesh.polygons:
    colour=palette[polygon.material_index] if mesh.attributes['part'].data[polygon.index].value==0 else (1,1,1,1)
    for corner in polygon.loop_indices:tone.data[corner].color=colour
images=atlas(receiver,high,WORK)
for o in high:bpy.data.objects.remove(o,do_unlink=True)
mats=[finish(n,images,r,m) for n,r,m in [('Face',.53,0),('Groom',.46,0),('FactionSilk',.49,.02),('Pearl robe',.55,.02),('Thread',.40,.42),('Regalia',.32,.56)]]
face=mats[0];tree=face.node_tree;skin=tree.nodes.new('ShaderNodeVertexColor');skin.layer_name='Complexion'
tree.links.new(skin.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
components=[t.value for t in mesh.attributes['part'].data]
mesh.materials.clear()
for m in mats:mesh.materials.append(m)
for p,i in zip(mesh.polygons,components):p.material_index=i
activate(receiver)
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.separate(type='MATERIAL');bpy.ops.object.mode_set(mode='OBJECT')
source=[o for o in bpy.context.scene.objects if o.type=='MESH']
for level,targets in enumerate(budgets):
    clones=[]
    for o in source:
        mat=o.data.materials[0];i=mats.index(mat)
        if level>0 and groups[i]=='groom':
            # Keep closed hairline and back silhouette at small sizes. Collapsing fine
            # strand triangles together would preferentially erase the scalp sheet.
            d=groom(curves,level);d.data.materials.append(mat)
            tree=mat.node_tree;pbr=tree.nodes.get('Principled BSDF')
            for socket in ('Base Color','Normal'):
                for link in list(pbr.inputs[socket].links):tree.links.remove(link)
            pbr.inputs['Base Color'].default_value=(.014,.009,.008,1)
            for node in list(tree.nodes):
                if node.type=='GROUP':tree.nodes.remove(node)
        else:
            d=o.copy();d.data=o.data.copy();bpy.context.collection.objects.link(d)
            reduce(d,targets[i])
        clones.append(d)
    body=join(clones,'Appearance')
    # Hulls of anatomical bands retain head, hem and sleeves in the light pass.
    import bmesh
    from collections import defaultdict
    buckets=defaultdict(list)
    for v in list(body.data.vertices)[::8]:
        x,y,z=v.co
        band=int(z/.27)
        side=0 if abs(x)<.19 else (1 if x>0 else -1)
        buckets[(band,side)].append(tuple(v.co))
    shells=[]
    for points in buckets.values():
        if len(points)<5:continue
        bm=bmesh.new()
        for point in points:bm.verts.new(point)
        bmesh.ops.convex_hull(bm,input=list(bm.verts))
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
        block=bpy.data.meshes.new('Shadow segment');bm.to_mesh(block);bm.free()
        obj=bpy.data.objects.new('Segment',block);bpy.context.collection.objects.link(obj);shells.append(obj)
    shadow=join(shells,'ShadowProxy');reduce(shadow,430);shadow.data.materials.clear()
    shade=bpy.data.materials.new('Shadow matte');shadow.data.materials.append(shade);shadow.name='ShadowProxy'
    # Normalize to the same placement as Art03.2 (asset origin at feet).
    for obj in (body,shadow):
        obj.data.validate();obj.data.update();obj.data.transform(Matrix.Scale(.786/1.91,4))
        for attribute in list(obj.data.color_attributes):
            if obj==shadow or attribute.name!='Complexion':obj.data.color_attributes.remove(attribute)
    activate(body);shadow.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT/f'master-{level}.glb'),use_selection=True,export_animations=False,export_skins=False,export_morph=False)
    bpy.data.objects.remove(shadow,do_unlink=True);bpy.data.objects.remove(body,do_unlink=True)
