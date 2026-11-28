import bpy
from mathutils import Vector

def render_portraits(folder,views):
    scene=bpy.context.scene
    scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True
    scene.render.resolution_x=640;scene.render.resolution_y=680;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='JPEG'
    scene.world=bpy.data.worlds.new('Ink studio');scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.16,.22,.24,1)
    for loc,energy,color in [((-.8,-1,1.3),35,(1,.88,.7)),((.9,-1,.6),24,(.68,.84,1)),((.4,.8,1),40,(.7,1,.96))]:
        light=bpy.data.lights.new('Silk softbox','AREA');light.energy=energy;light.size=.8;light.color=color
        obj=bpy.data.objects.new('Softbox',light);scene.collection.objects.link(obj);obj.location=loc
        obj.rotation_euler=(Vector((0,0,.4))-obj.location).to_track_quat('-Z','Y').to_euler()
    cam=bpy.data.cameras.new('Study');cam.type='ORTHO'
    obj=bpy.data.objects.new('Camera',cam);scene.collection.objects.link(obj);scene.camera=obj
    for label,loc,target,span in views:
        obj.location=loc;obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
        cam.ortho_scale=span;scene.render.filepath=str(folder/f'blender-{label}.jpg')
        bpy.ops.render.render(write_still=True)
