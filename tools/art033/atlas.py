"""Bake unlit surface colour, selected-to-active tangent normals and low-surface AO."""
import bpy,numpy as np

def activate(obj):
    bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj

def atlas(receiver,high,tmp):
    activate(receiver)
    mesh=receiver.data
    uv=mesh.uv_layers.new(name='Atlas');mesh.uv_layers.active=uv;uv.active_render=True
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.10,island_margin=.002)
    bpy.ops.object.mode_set(mode='OBJECT')
    # Capture each low polygon's actual source colour without projecting through layered robes.
    materials=set(mesh.materials)
    for mat in materials:
        tree=mat.node_tree;shader=tree.nodes.get('Principled BSDF')
        emit=tree.nodes.new('ShaderNodeEmission');color=shader.inputs['Base Color']
        emit.inputs['Color'].default_value=color.default_value
        if color.is_linked:tree.links.new(color.links[0].from_socket,emit.inputs['Color'])
        tree.links.new(emit.outputs[0],tree.nodes.get('Material Output').inputs['Surface'])
    scene=bpy.context.scene
    scene.render.engine='CYCLES';scene.cycles.samples=4;scene.cycles.bake_type='NORMAL'
    for kind in ['DIFFUSE','NORMAL','AO']:
        size=2048 if kind=='DIFFUSE' else 1024
        image=bpy.data.images.new('Master '+kind,size,size,alpha=True)
        if kind!='DIFFUSE':image.colorspace_settings.name='Non-Color'
        for material in materials:
            nodes=material.node_tree.nodes;node=nodes.new('ShaderNodeTexImage');node.image=image;nodes.active=node
        activate(receiver)
        for o in high:
            o.hide_render=kind!='NORMAL'
            if kind=='NORMAL':o.select_set(True)
        bpy.ops.object.bake(type='EMIT' if kind=='DIFFUSE' else kind,pass_filter={'COLOR'} if kind=='DIFFUSE' else {'COLOR','DIRECT','INDIRECT'},
            use_selected_to_active=kind=='NORMAL',cage_extrusion=.013,max_ray_distance=.035,margin=5)
        if kind=='AO':
            data=np.empty(size*size*4,np.float32);image.pixels.foreach_get(data);data=data.reshape(-1,4)
            data[:,:3]=.65+.35*data[:,:3];image.pixels.foreach_set(data.ravel())
        image.filepath_raw=str(tmp/(kind+'.png'));image.file_format='PNG';image.save();image.pack()
    for layer in list(mesh.uv_layers):
        if layer.name!='Atlas':mesh.uv_layers.remove(layer)
    return {k:bpy.data.images['Master '+k] for k in ('DIFFUSE','NORMAL','AO')}

def finish(name,images,rough,metal):
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    tree=mat.node_tree;p=tree.nodes.get('Principled BSDF')
    p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    def texture(key):
        n=tree.nodes.new('ShaderNodeTexImage');n.image=images[key];return n.outputs['Color']
    tree.links.new(texture('DIFFUSE'),p.inputs['Base Color'])
    bump=tree.nodes.new('ShaderNodeNormalMap');bump.inputs['Strength'].default_value=.08 if name=='Face' else .35
    tree.links.new(texture('NORMAL'),bump.inputs['Color']);tree.links.new(bump.outputs[0],p.inputs['Normal'])
    group=bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
    if not group.interface.items_tree.get('Occlusion'):group.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
    extras=tree.nodes.new('ShaderNodeGroup');extras.node_tree=group;tree.links.new(texture('AO'),extras.inputs['Occlusion'])
    return mat
