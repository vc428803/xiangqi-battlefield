"""Bake shared tangent normal and AO/roughness/metallic maps onto one UV atlas."""
import bpy
import numpy as np
from pathlib import Path

def activate(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj

def simplify(obj,ratio):
    activate(obj)
    mod=obj.modifiers.new('Silhouette simplification','DECIMATE')
    mod.ratio=min(1,ratio)
    bpy.ops.object.modifier_apply(modifier=mod.name)

def baked_receiver(kind,source,folder):
    roof=kind=='gate'
    mesh=source.copy();mesh.data=source.data.copy()
    mesh.name='Baked roof' if roof else 'Baked mantle'
    bpy.context.collection.objects.link(mesh)
    simplify(mesh,.35 if roof else .7)
    original_uv=mesh.data.uv_layers.active.name
    atlas=mesh.data.uv_layers.new(name='ReliefAtlas')
    atlas_name=atlas.name
    mesh.data.uv_layers.active=atlas;atlas.active_render=True
    activate(mesh)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.12,island_margin=.016)
    bpy.ops.object.mode_set(mode='OBJECT')
    mat=mesh.data.materials[0].copy()
    mat.name='PatinatedTile' if roof else 'WovenMantle'
    mesh.data.materials.clear();mesh.data.materials.append(mat)
    tree=mat.node_tree;p=tree.nodes.get('Principled BSDF')
    uv=tree.nodes.new('ShaderNodeUVMap');uv.uv_map=original_uv
    for n in list(tree.nodes):
        if n.type=='TEX_IMAGE':tree.links.new(uv.outputs['UV'],n.inputs['Vector'])
    coords=tree.nodes.new('ShaderNodeUVMap');coords.uv_map=atlas_name
    size=256
    def target(suffix):
        image=bpy.data.images.new(kind+'-'+suffix,size,size,alpha=False)
        image.colorspace_settings.name='Non-Color'
        n=tree.nodes.new('ShaderNodeTexImage');n.image=image;tree.nodes.active=n
        tree.links.new(coords.outputs['UV'],n.inputs['Vector'])
        return n
    def save(im):
        im.filepath_raw=str(folder/(im.name+'.png'));im.file_format='PNG';im.save();im.pack()
    normal=target('normal')
    sources=([source,bpy.data.objects['Tile channels'],bpy.data.objects['Tile courses']] if roof else [source])
    activate(mesh)
    for obj in sources:obj.select_set(True)
    scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=8
    bpy.ops.object.bake(type='NORMAL',use_selected_to_active=True,cage_extrusion=.028 if roof else .005,
                        max_ray_distance=.065 if roof else .013,margin=6,normal_space='TANGENT')
    save(normal.image)
    orm=target('orm')
    for obj in sources:obj.hide_render=True
    activate(mesh)
    bpy.ops.object.bake(type='AO',use_selected_to_active=False,margin=6)
    for obj in sources:obj.hide_render=False
    pixels=np.empty(size*size*4,dtype=np.float32)
    orm.image.pixels.foreach_get(pixels);pixels=pixels.reshape(-1,4)
    pixels[:,0]=.55+.45*pixels[:,0]
    pixels[:,1]=float(p.inputs['Roughness'].default_value)
    pixels[:,2]=float(p.inputs['Metallic'].default_value)
    orm.image.pixels.foreach_set(pixels.ravel());save(orm.image)
    separate=tree.nodes.new('ShaderNodeSeparateColor')
    tree.links.new(orm.outputs['Color'],separate.inputs['Color'])
    for channel,key in [('Green','Roughness'),('Blue','Metallic')]:tree.links.new(separate.outputs[channel],p.inputs[key])
    group=bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
    if not group.interface.items_tree.get('Occlusion'):group.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
    output=tree.nodes.new('ShaderNodeGroup');output.node_tree=group;tree.links.new(separate.outputs['Red'],output.inputs['Occlusion'])
    n=tree.nodes.new('ShaderNodeNormalMap');n.uv_map=atlas_name
    n.inputs['Strength'].default_value=.77
    tree.links.new(normal.outputs['Color'],n.inputs['Color']);tree.links.new(n.outputs['Normal'],p.inputs['Normal'])
    return mesh
