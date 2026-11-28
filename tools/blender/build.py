from pathlib import Path
import sys
import bpy
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
import workshop as kit
import gate
import master

root=kit.ROOT
for folder in ['art/source','art/materials','public/models/cultivation','docs/phase071c2']:
    (root/folder).mkdir(parents=True,exist_ok=True)
print('Blender',bpy.app.version_string,'exporter',bpy.ops.export_scene.gltf.get_rna_type().identifier,flush=True)

def render(kind):
    scene=bpy.context.scene
    scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=6
    scene.cycles.use_denoising=True
    scene.render.resolution_x=720;scene.render.resolution_y=720;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=90
    scene.world=bpy.data.worlds.new('Jade studio');scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.22,.29,.30,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=.65
    scale=1 if kind=='gate' else .3
    for loc,energy,size,tint in [((-3,-4,5),410,4,(1,.88,.70)),((3,-2,3),220,3,(.70,.84,1)),((1,3,4),450,2,(1,.89,.69))]:
        lamp=bpy.data.lights.new('Softbox','AREA');lamp.energy=energy*scale**2;lamp.shape='DISK';lamp.size=size*scale;lamp.color=tint
        obj=bpy.data.objects.new('Softbox',lamp);scene.collection.objects.link(obj)
        obj.location=Vector(loc)*scale;obj.rotation_euler=(-obj.location).to_track_quat('-Z','Y').to_euler()
    camera=bpy.data.cameras.new('Portrait lens');camera.type='ORTHO'
    cam=bpy.data.objects.new('Review camera',camera);scene.collection.objects.link(cam);scene.camera=cam
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.015))
    bpy.context.object.data.materials.append(kit.material('Studio ground',(.066,.093,.098)))
    views=([('front',(0,-6,2.6),(0,0,1.05),4.45),('oblique',(4,-6,3.15),(0,0,1.02),4.25),('brackets',(1.8,-3,1.7),(.66,0,1.37),1.48)]
           if kind=='gate' else [('front',(.16,-2,.93),(0,0,.39),.91),('profile',(1.8,-.42,.70),(0,0,.39),.91),('crown',(.34,-1.7,.84),(0,0,.625),.38)])
    for label,loc,target,span in views:
        cam.location=loc;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=span
        scene.render.filepath=str(root/'docs/phase071c2'/f'blender-{kind}-{label}.jpg')
        bpy.ops.render.render(write_still=True)

for kind,module in [('gate',gate),('master',master)]:
    for level,d in [('standard',1),('high',2)]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version=0
        kit.detail=d;kit.palette(kind);module.build();kit.finish()
        if d==2:
            bpy.ops.wm.save_as_mainfile(filepath=str(root/'art/source'/f'{kind}.blend'),compress=True)
        # Batch rigid web primitives by material. Editable source retains semantic pieces.
        bpy.ops.object.select_all(action='SELECT')
        bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]
        bpy.ops.object.join()
        bpy.context.object.name=kind.title()
        if d==1:
            # Preserve smooth silhouette and UV seams while simplifying hidden detail.
            lod=bpy.context.object.modifiers.new('Board LOD','DECIMATE')
            lod.ratio=.68
            bpy.ops.object.modifier_apply(modifier=lod.name)
        print('Export',kind,level,flush=True)
        bpy.ops.export_scene.gltf(filepath=str(root/'public/models/cultivation'/f'{kind}-{level}.glb'),
            export_format='GLB',export_image_format='JPEG',export_jpeg_quality=84,export_yup=True,export_texcoords=True,export_normals=True,export_tangents=False)
        if d==2:render(kind)
