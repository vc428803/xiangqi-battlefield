"""Editable details from the portrait and costume studies."""
from math import pi,sin,cos,exp
from random import Random
import bpy
from mathutils import Vector
from studio import material,M,grid,curve,paths,bead

def jade_and_crown():
    for obj in bpy.context.scene.objects:
        if obj.name.startswith(('Carved tally','Pendant tassels','Knotted silk cord')):
            obj.hide_render=True
            obj.hide_set(True)
    # Bi disc, drilled through, with a cord passing through the aperture.
    def jade(u,v):
        a,b=2*pi*u,2*pi*v
        r=.032+.014*cos(b)
        return (.128+r*cos(a),-.241+.009*sin(b),.904+r*sin(a))
    grid('Hetian jade | pierced bi','Jade',88,24,jade)
    cords=[]
    for s in [-1,1]:
        cords.append(curve(lambda t:(.087+.041*t+s*.006*sin(pi*t),-.206-.035*t,.904+.19*(1-t)+.017*t*t),45))
    paths('Woven double silk suspension','Garnet',cords,.0026)
    for j in range(4):
        bead('Seed pearl spacer','Gold' if j%2==0 else 'Jade',(.128,-.241,.848-j*.010),(.005,.005,.006))
    strands=[]
    for j in range(50):
        a=j*2.39996
        strands.append(curve(lambda t:(.128+(.002+.010*t)*cos(a)+.009*t*t,-.241+(.002+.006*t)*sin(a),.812-.083*t-.006*t*sin(a)),18))
    paths('Hand-knotted tassel','Garnet',strands,.00085)
    # A pierced head pin keeps the narrow crown readable in profile.
    crown=next(o for o in bpy.context.scene.objects if o.name.startswith('Crown finial'))
    center=crown.matrix_world.translation.copy()+Vector((0,0,-.064))
    paths('Crosswise coronet pin','Gold',[[center+Vector((-.083,0,0)),center+Vector((.089,0,.001))]],.0019)
    for s in [-1,1]:
        leaves=[]
        for k in range(5):
            a=k*2*pi/5
            leaves.append(curve(lambda t:center+Vector((s*(.073+.012*sin(pi*t)),.006*cos(a)*sin(pi*t),.006*sin(a)*sin(pi*t)+.004*cos(pi*t))),20))
        paths('Filigree pin-head','Gold',leaves,.0013)

def groom():
    rng=Random(103)
    for obj in bpy.context.scene.objects:
        if obj.name not in ('Ink hair','Chestnut strands','Ash strands'):continue
        for spline in obj.data.splines:
            pts=spline.points
            root=pts[0].co
            if root.y<-.075 and root.z>1.69:
                # Open the temples and stagger the hairline about the central widow's peak.
                shift=.016*min(1,abs(root.x)/.06)**1.5+rng.uniform(-.002,.002)
                for i,pt in enumerate(pts):
                    f=(1-i/(len(pts)-1))**3
                    pt.co.z+=shift*f
                    pt.co.y+=.006*f
                    pt.radius*=.84
            elif pts[-1].co.z<1.43:
                for i,pt in enumerate(pts):
                    t=i/(len(pts)-1)
                    pt.co.x+=.023*t*t*sin(root.x*100+3*t)
                    pt.co.y+=.016*t*t
    # Hair and brushed metal respond differently to a grazing light.
    for name in ['Ink hair','Chestnut strands','Ash strands','Hair']:
        p=M[name].node_tree.nodes.get('Principled BSDF')
        anis=next((socket for socket in p.inputs if 'Anisotrop' in socket.name and 'Rotation' not in socket.name),None)
        if anis:anis.default_value=.54
        p.inputs['Roughness'].default_value=.40

def surfaces():
    for name,value in [('Garnet',(.23,.022,.016)),('Ivory',(.81,.71,.54)),('Plum',(.12,.021,.012))]:
        m=M[name]
        p=m.node_tree.nodes.get('Principled BSDF')
        for n in m.node_tree.nodes:
            if n.type=='VALTORGB' and n.outputs[0].links and n.outputs[0].links[0].to_socket.name=='Base Color':
                for pt,k in zip(n.color_ramp.elements,[.62,1.06]):
                    pt.color=(*(x*k for x in value),1)
        p.inputs['Sheen Weight'].default_value=.31
    mat=M['Skin']
    tree=mat.node_tree
    shader=tree.nodes.get('Principled BSDF')
    shader.inputs['Subsurface Weight'].default_value=.105
    old=shader.inputs['Base Color'].links[0].from_socket
    noise=tree.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=165
    noise.inputs['Detail'].default_value=3
    ramp=tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color=(.65,.48,.40,1)
    ramp.color_ramp.elements[1].color=(1,.96,.92,1)
    mix=tree.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.46
    tree.links.new(noise.outputs['Fac'],ramp.inputs[0]);tree.links.new(ramp.outputs[0],mix.inputs[2])
    tree.links.new(old,mix.inputs[1]);tree.links.new(mix.outputs[0],shader.inputs['Base Color'])
