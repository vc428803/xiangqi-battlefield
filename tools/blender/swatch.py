"""Collapse opaque untextured pigments into one primitive per moving part.
Base colour uses vertex colours; a tiny shared linear strip preserves PBR response.
"""
import bpy

class Swatches:
    def __init__(self, names):
        self.names=sorted(names)
        self.material=bpy.data.materials.new('EnamelPalette')
        self.material.use_nodes=True
        tree=self.material.node_tree
        p=tree.nodes.get('Principled BSDF')
        color=tree.nodes.new('ShaderNodeVertexColor')
        color.layer_name='Enamel'
        tree.links.new(color.outputs['Color'],p.inputs['Base Color'])
        size=len(self.names)
        image=bpy.data.images.new('SurfaceResponse',size,1,alpha=False)
        image.colorspace_settings.name='Non-Color'
        pixels=[]
        for name in self.names:
            src=bpy.data.materials[name].node_tree.nodes.get('Principled BSDF')
            pixels.extend((1,src.inputs['Roughness'].default_value,src.inputs['Metallic'].default_value,1))
        image.pixels.foreach_set(pixels);image.pack()
        tex=tree.nodes.new('ShaderNodeTexImage');tex.image=image;tex.interpolation='Closest'
        uv=tree.nodes.new('ShaderNodeUVMap');uv.uv_map='SurfaceUV'
        tree.links.new(uv.outputs['UV'],tex.inputs['Vector'])
        split=tree.nodes.new('ShaderNodeSeparateColor')
        tree.links.new(tex.outputs['Color'],split.inputs['Color'])
        for channel,slot in [('Green','Roughness'),('Blue','Metallic')]:
            tree.links.new(split.outputs[channel],p.inputs[slot])

    def apply(self,obj):
        mesh=obj.data
        colors=mesh.color_attributes.new(name='Enamel',type='BYTE_COLOR',domain='CORNER')
        uv=mesh.uv_layers.new(name='SurfaceUV')
        index=len(mesh.materials);mesh.materials.append(self.material)
        for poly in mesh.polygons:
            mat=mesh.materials[poly.material_index]
            merged=mat.name in self.names
            pigment=mat.diffuse_color if merged else (1,1,1,1)
            u=(self.names.index(mat.name)+.5)/len(self.names) if merged else .5
            for loop in poly.loop_indices:
                colors.data[loop].color=pigment
                uv.data[loop].uv=(u,.5)
            if merged:poly.material_index=index
