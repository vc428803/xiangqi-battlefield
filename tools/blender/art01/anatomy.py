from math import exp
from mathutils import Matrix
from studio import *

def smooth(x):
    t=max(0,min(1,x));return t*t*(3-2*t)
shoulder=lambda s:Vector((s*.173,.012,1.439))
elbow=lambda s:Vector((s*.325,.013,1.172))
wrist=lambda s:Vector((s*.402,-.044,.967))
def rotations(s):
    return (Matrix.Rotation(1.03 if s<0 else -.23,3,'Y'),Matrix.Rotation(.64 if s<0 else -.21,3,'Y'))
def arm(s,p,fore=1):
    a,b=rotations(s);e=elbow(s);j=shoulder(s)
    return j+a@(e+(p-e).lerp(b@(p-e),fore)-j)

def body():
    path=ROOT/'art/third-party/blender-studio/realistic_human_base.blend'
    with bpy.data.libraries.load(str(path),link=False) as (source,dest):
        dest.meshes=['GEO-rain_body_Data.002']
    original=dest.meshes[0]
    # Copy only coordinates and topology, excluding external drivers, texts, custom properties and materials.
    me=bpy.data.meshes.new('Anatomical quad cage');me.from_pydata([v.co.copy() for v in original.vertices],[],[tuple(f.vertices) for f in original.polygons]);me.update()
    bpy.data.meshes.remove(original)
    o=bpy.data.objects.new('Sect master • anatomical sculpt',me);bpy.context.collection.objects.link(o)
    me.materials.append(M['Skin']);me.materials.append(M['Lip'])
    for f in me.polygons:
        f.use_smooth=True
        x,y,z=f.center
        # The lips retain the uninterrupted skin surface.
    complexion=me.color_attributes.new(name='Complexion',type='FLOAT_COLOR',domain='POINT')
    skin=M['Skin'].node_tree
    shader=skin.nodes.get('Principled BSDF')
    blend=skin.nodes.new('ShaderNodeMixRGB');blend.blend_type='MULTIPLY';blend.inputs[0].default_value=1
    pigment=skin.nodes.new('ShaderNodeVertexColor');pigment.layer_name=complexion.name
    skin.links.new(shader.inputs['Base Color'].links[0].from_socket,blend.inputs[1])
    skin.links.new(pigment.outputs['Color'],blend.inputs[2]);skin.links.new(blend.outputs[0],shader.inputs['Base Color'])
    for v in me.vertices:
        x,y,z=v.co
        lip=exp(-((z-1.608)/.008)**2-(x/.024)**4) if y<-.10 else 0
        cheek=exp(-((abs(x)-.048)/.024)**2-((z-1.65)/.02)**2) if y<-.075 else 0
        complexion.data[v.index].color=(1,.94-.49*lip-.13*cheek,.89-.39*lip-.09*cheek,1)
        if z>1.54:
            # Reshape the mandibular angle, cheek plane and superciliary ridge in the base topology.
            v.co.x*=1+.045*exp(-((z-1.596)/.032)**2)-.024*exp(-((z-1.65)/.03)**2)
            if y<-.05:
                v.co.y-=.003*exp(-((abs(x)-.045)/.025)**2-((z-1.659)/.019)**2)+.003*exp(-((abs(x)-.031)/.022)**2-((z-1.696)/.009)**2)
    rig=bpy.data.armatures.new('Rest skeleton');obj=bpy.data.objects.new('Pose • shoulders and forearms',rig);bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj;obj.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
    def bone(name,h,t,parent=None):
        bone=rig.edit_bones.new(name);bone.head=h;bone.tail=t
        if parent:bone.parent=rig.edit_bones[parent]
    bone('Trunk',(0,0,.86),(0,0,1.52))
    for s,end in [(-1,'R'),(1,'L')]:
        bone('Upper.'+end,shoulder(s),elbow(s),'Trunk');bone('Fore.'+end,elbow(s),wrist(s),'Upper.'+end)
    bpy.ops.object.mode_set(mode='OBJECT');obj.show_in_front=False;obj.display_type='WIRE'
    groups={b.name:o.vertex_groups.new(name=b.name) for b in rig.bones}
    for v in me.vertices:
        x,y,z=v.co;side='R' if x<0 else 'L'
        edge=.14+max(0,1.44-z)*.215
        w=smooth((abs(x)-edge)/.065)*smooth((1.555-z)/.095)*smooth((z-.70)/.06)
        f=smooth((1.23-z)/.107)
        for name,value in [('Trunk',1-w),('Upper.'+side,w*(1-f)),('Fore.'+side,w*f)]:
            if value:groups[name].add([v.index],value,'REPLACE')
    mod=o.modifiers.new('Editable presentation pose','ARMATURE');mod.object=obj;mod.use_deform_preserve_volume=True
    for s,end in [(-1,'R'),(1,'L')]:
        for prefix,rot in zip(['Upper.','Fore.'],rotations(s)):
            pb=obj.pose.bones[prefix+end];basis=pb.bone.matrix_local.to_3x3();pb.rotation_quaternion=(basis.inverted()@rot@basis).to_quaternion()
    sub=o.modifiers.new('Portrait surface','SUBSURF');sub.levels=2
    o['source']='Blender Studio • Project Heist, realistic_human_base.blend • CC BY 4.0. Modified anatomy, pose and surface.'
    bpy.context.view_layer.update()
    head=o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    for s in [-1,1]:
        x=s*.02982
        bead('Eye','Sclera',(x,-.1165,1.6771),(.0124,.0124,.0124))
        bead('Limbus','Hair',(x,-.1281,1.6771),(.0059,.0015,.0059))
        bead('Iris','Iris',(x,-.1292,1.6771),(.0051,.001,.0051))
        bead('Pupil','Pupil',(x,-.13,1.6771),(.0023,.00055,.0023))
        lines=[]
        for k in range(65):
            strand=[]
            for j in range(6):
                t=(k+j*.9)/71
                x=s*(.011+.044*t)
                z=1.693+.008*sin(pi*t)-.003*t+.004*(1-t)*j/5+.00065*sin(k*2)
                hit,point,_,_=head.ray_cast(Vector((x,-.5,z)),Vector((0,1,0)))
                if hit:strand.append((x,point.y-.0006,z))
            if len(strand)>1:lines.append(strand)
        paths('Brow hairs','Hair',lines,.00048)
