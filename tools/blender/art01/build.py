"""Build and photograph the editable portrait in a clean, offline Blender session."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from studio import *
from anatomy import body,arm,wrist
from vestments import tailoring,sleeves
from regalia import coiffure,nimbus,plinth

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
setup();layer('01 • Anatomy & pose');body()
layer('02 • Tailored silks');tailoring();sleeves()
layer('03 • Hair and crown');coiffure()
layer('04 • Regalia and stone');nimbus();plinth()
layer('05 • Portrait atelier')
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=16;scene.cycles.use_denoising=True
scene.world=bpy.data.worlds.new('Quiet slate');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.28,.32,.36,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.32
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.156))
floor=bpy.context.object;floor.name='Studio cyclorama';floor.data.materials.append(material('Studio slate',(.049,.069,.079),.81))
def aim(o,point):o.rotation_euler=(Vector(point)-o.location).to_track_quat('-Z','Y').to_euler()
for name,loc,power,size,color in [('Softbox',(-2.1,-2.7,3.3),300,2,(1,.87,.72)),('Bounce',(2,-1.8,2),135,1.65,(.73,.86,1)),('Rim',(.45,1.7,2.8),350,1.25,(1,.81,.56)),('Eyes',(-.15,-1.6,1.9),18,.5,(1,.98,.9))]:
    light=bpy.data.lights.new(name,'AREA');light.energy=power;light.size=size;light.color=color
    o=bpy.data.objects.new(name,light);bpy.context.collection.objects.link(o);o.location=loc;aim(o,(0,0,1.22))
hand=arm(-1,Vector((-.42,-.086,.84)))
views=[('front',(.32,-3.8,1.62),(-.10,0,.90),2.31),('side',(3.3,-.48,1.52),(0,0,.9),2.31),
       ('back',(-.33,3.8,1.60),(-.10,0,.9),2.31),('face',(.28,-1.75,1.75),(0,-.04,1.685),.43),
       ('hand',hand+Vector((-.42,-.96,.54)),hand,.32),
       ('silk',(.26,-2.3,1.27),(0,-.05,.95),1.12),('regalia',(.28,-1.6,.47),(0,-.10,-.013),.91)]
geo=ROOT/'art/source/art01';geo.mkdir(parents=True,exist_ok=True)
shots=ROOT/'docs/art01';shots.mkdir(parents=True,exist_ok=True)
scene.render.resolution_x=760;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=94
cameras=[]
for name,loc,target,span in views:
    cam=bpy.data.cameras.new(name);cam.type='ORTHO';cam.ortho_scale=span
    o=bpy.data.objects.new('Inspection • '+name,cam);bpy.context.collection.objects.link(o);o.location=loc;aim(o,target);cameras.append(o)
scene.camera=cameras[0]
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':area.spaces.active.region_3d.view_perspective='CAMERA'
scene['Attribution']='Human anatomy adapted from Blender Studio, Project Heist / Free Male Base Mesh, course by Julien Kaspar. CC BY 4.0. See docs/THIRD_PARTY_ASSETS.md.'
bpy.ops.wm.save_as_mainfile(filepath=str(geo/'sect-master.blend'),compress=True)
for view,cam in zip(views,cameras):
    scene.camera=cam;scene.render.filepath=str(shots/(view[0]+'.jpg'));bpy.ops.render.render(write_still=True)
