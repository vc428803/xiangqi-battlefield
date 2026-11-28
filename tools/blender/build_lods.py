"""Run inside Blender. Read original C.2 blends; keep the authored originals untouched."""
from pathlib import Path
import bpy
import sys
import tempfile


sys.path.insert(0,str(Path(__file__).resolve().parent))
from bake_lod import activate,simplify,baked_receiver
from refine_master import refine

root=Path(__file__).resolve().parents[2]
dest=root/'public/models/cultivation/lod'
maps=root/'art/materials/lod'
dest.mkdir(parents=True,exist_ok=True);maps.mkdir(parents=True,exist_ok=True)

def duplicate(obj):
    d=obj.copy();d.data=obj.data.copy()
    bpy.context.collection.objects.link(d)
    return d

def batch(objects,name):
    activate(objects[0])
    for obj in objects:obj.select_set(True)
    bpy.ops.object.join()
    objects[0].name=name
    return objects[0]

def triangles(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)

def batch_palette(obj,kind):
    # Preserve gold, emissive jade and faction dye as independent PBR treatments.
    # Flat pigments with similar surface response share one draw on the board.
    tones=({'InkHair','WarmSkin','Lips','MoonSilk'} if kind=='master' else {'NightTile','TileLip'})
    palette=bpy.data.materials.new('Painted porcelain' if kind=='master' else 'Glazed ceramic')
    palette.use_nodes=True
    tree=palette.node_tree;bsdf=tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value=.52 if kind=='master' else .37
    bsdf.inputs['Metallic'].default_value=0 if kind=='master' else .2
    attr=tree.nodes.new('ShaderNodeVertexColor');attr.layer_name='Pigment'
    tree.links.new(attr.outputs['Color'],bsdf.inputs['Base Color'])
    colors=obj.data.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='CORNER')
    slot=len(obj.data.materials);obj.data.materials.append(palette)
    for poly in obj.data.polygons:
        m=obj.data.materials[poly.material_index]
        tint=m.diffuse_color if m.name in tones else (1,1,1,1)
        for i in poly.loop_indices:colors.data[i].color=tint
        if m.name in tones:poly.material_index=slot

def export(kind,level):
    bpy.ops.export_scene.gltf(filepath=str(dest/f'{kind}-{level}.glb'),use_selection=True,
        export_format='GLB',export_yup=True,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression',export_image_format='AUTO',export_jpeg_quality=82)
scratch=tempfile.TemporaryDirectory(dir=maps)
for kind in ['master','gate']:
    bpy.ops.wm.open_mainfile(filepath=str(root/'art/source'/f'{kind}.blend'))
    bpy.context.preferences.filepaths.save_version=0
    if kind=='master':
        refine()
        bpy.ops.wm.save_as_mainfile(filepath=str(root/'art/source/master-refined.blend'),compress=True)
    original=list(bpy.context.scene.objects)
    shadow_names=({'Inner gown','Brocade mantle','Left sleeve','Right sleeve','Face','Long hair'} if kind=='master'
                  else {'Stone terrace','Stone pillars','Glazed tile fields','Carved lintel','Pierced lattice','Moon portal'})
    proxy=batch([duplicate(o) for o in original if o.name in shadow_names],'ShadowProxy')
    simplify(proxy,(620 if kind=='master' else 1200)/triangles(proxy))
    proxy.data.materials.clear()
    proxy.data.materials.append(bpy.data.materials.new('ShadowHull'))
    proxy.hide_render=True
    def output(objects,level,budget=None):
        surface=batch([duplicate(o) for o in objects],'Appearance')
        if budget:
            simplify(surface,budget/triangles(surface))
            batch_palette(surface,kind)
        activate(surface);proxy.hide_render=False;proxy.select_set(True)
        export(kind,level)
        proxy.hide_render=True
        print(kind,level,'visible',triangles(surface),'shadow',triangles(proxy),flush=True)
        bpy.data.objects.remove(surface,do_unlink=True)
    # JPEG base colour; normal and ORM remain lossless data textures.
    for im in list(bpy.data.images):
        if im.packed_file:
            im.file_format='JPEG';im.filepath_raw=str(Path(scratch.name)/(kind+'-base.jpg'))
            im.save();im.pack()
    output(original,0)
    name='Glazed tile fields' if kind=='gate' else 'Brocade mantle'
    receiver=baked_receiver(kind,bpy.data.objects[name],maps)
    ribs=[]
    if kind=='gate':
        ridge=duplicate(bpy.data.objects['Tile channels'])
        simplify(ridge,.09)
        ribs=[ridge]
    for level,budget in [(1,24000 if kind=='gate' else 9600),(2,10800 if kind=='gate' else 3800)]:
        omit={name}
        if kind=='gate':omit.update(['Tile channels','Tile courses'])
        if level==2:omit.update(['Combed hair','Cloud scroll frieze','Eave end caps','Temple filigree'])
        for im in bpy.data.images:
            if im.name in ('CloudStone','FactionSilk'):
                size=1024 if level==1 and kind=='gate' else 512
                if im.size[0]>size:
                    im.scale(size,size);im.filepath_raw=str(Path(scratch.name)/f'{kind}-base-{size}.jpg');im.save();im.pack()
        output([o for o in original if o.name not in omit]+[receiver]+(ribs if level==1 else []),level,budget)
scratch.cleanup()
