"""Fitted silk and couched metallic thread. Parametric coordinates follow the existing cut panels."""
import math
from math import sin,cos,pi,exp
import bpy
from mathutils import Vector
from studio import grid,paths,curve,material,M

def surface(ob,nu,nv):
    def sample(u,v):
        x=(u%1)*nu; y=max(0,min(.999999,v))*nv
        i,j=int(x),int(y)
        verts=ob.data.vertices
        k=j*(nu+1)+i
        a=verts[k].co.lerp(verts[k+1].co,x-i)
        b=verts[k+nu+1].co.lerp(verts[k+nu+2].co,x-i)
        return a.lerp(b,y-j)
    return sample

def weave():
    material('Oxide silk',(.165,.019,.012),.49,grain=.00025,sheen=.38)
    material('Honey binding',(.44,.234,.067),.43,.47)
    material('Champagne thread',(.67,.48,.205),.43,.40)
    from mathutils.bvhtree import BVHTree
    body=next(o for o in bpy.context.scene.objects if o.name.startswith('Sect master'))
    skin=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
    sleeves=[o for o in bpy.context.scene.objects if o.name.startswith('Lined elbow sleeve')]
    for ob in bpy.context.scene.objects:
        if ob.name.startswith(('Folded cuff binding','Split cloud mantle','Mantle selvage','Cloud seed brocade')):
            ob.hide_render=True
            ob.hide_set(True)
    for ob in sleeves:
        sample=surface(ob,96,68)
        for j in range(69):
            t=j/68
            for i in range(97):
                a=2*pi*i/96
                v=ob.data.vertices[j*97+i]
                # Lower cloth hangs below the forearm; creases turn from elbow towards cuff.
                lower=.5-.5*sin(a)
                v.co.z-=.035*lower*t**1.3+.013*cos(3*a-2*t)*lower*sin(pi*t)
                v.co.y+=.012*sin(3*a+3*t)*lower*t+.009*exp(-((t-.49)/.14)**2)*cos(7*a+4*t)
        # Keep the open shoulder seam, fit exposed elbow and forearm panels outside skin.
        for j in range(12,69):
            for i in range(97):
                vertex=ob.data.vertices[j*97+i]
                nearest,normal,_,distance=skin.find_nearest(vertex.co)
                clearance=.003 if ob.data.materials[0].name=='Ivory' else .009
                signed=(vertex.co-nearest).dot(normal)
                if signed<clearance:
                    vertex.co+=normal*(clearance-signed)*min(1,(j-11)/7)
        ob.data.update()
        if ob.data.materials[0].name!='Garnet':continue
        def outer(u,t):
            p=sample(u,t)
            normal=(sample(u+.0003,t)-sample(u-.0003,t)).cross(sample(u,t+.0003)-sample(u,t-.0003)).normalized()
            # The mesh normals can face inwards depending on the arm. Check against rail.
            if normal.dot(p-sample(u+.5,t))<0:normal.negate()
            return p+normal*.002
        grid('Brocade cuff facing','Oxide silk',96,6,lambda u,v:outer(u,.824+.168*v),.001)
        for v in [.833,.849,.973,.989]:
            paths('Cuff couched pearl line','Champagne thread',[curve(lambda u:outer(u,v),150)],.0013)
        vines=[]
        for j in range(15):
            for s in (-1,1):
                vines.append(curve(lambda t:outer((j+.5+s*.47*t)/15,.859+.085*sin(pi*t*.83)),23))
                for k in range(3):
                    vines.append(curve(lambda t:outer((j+.5+s*(.1*k+.06+.15*t))/15,.872+.018*k+.043*sin(pi*t)),16))
        paths('Facing honeysuckle embroidery','Honey binding',vines,.00135)

    robe=next(o for o in bpy.context.scene.objects if o.name.startswith('Pearl silk long'))
    inner=surface(robe,170,86)
    def apron(u,v):
        # Free front apron narrows into the waistband; tracking the inner robe avoids burying the hem.
        p=inner((u-.5)*(.144-.044*v),.040+.643*v)
        p.y-=.009+.016*(1-v)**2+.005*cos(5*pi*u)*sin(pi*v)
        p.z+=.035*(abs(2*u-1)**1.7)*(1-v)**4
        return p
    grid('Hanging split-silk court apron','Ivory',56,52,apron,.0018)
    def thread(u,v):
        return apron(u,v)+Vector((0,-.0018,0))
    motifs=[]
    for s in [-1,1]:
        for i in range(3):
            motifs.append(curve(lambda t:thread(.5+s*(.44-.017*i),.012+.982*t),78))
        # An asymmetric mountain-and-cloud landscape worked into the low hem.
        for j in range(4):
            motifs.append(curve(lambda t:thread(.5+s*.42*t,.08+.15*(1-t)+.027*sin(t*11+.6*j)+.009*j),65))
        for j in range(8):
            h=.29+j*.073
            motifs.append(curve(lambda t:thread(.5+s*(.39-.15*t+.028*sin(2*pi*t)),h+.047*sin(pi*t)),25))
    paths('Couched mountain borders','Honey binding',motifs,.0012)

    for ob in [o for o in bpy.context.scene.objects if o.name.startswith('Folded silk lapel')]:
        sample=surface(ob,10,60)
        def edging(u,v):
            return sample(.025+.32*u,v)+Vector((0,-.003,0))
        grid('Burgundy collar galloon','Oxide silk',10,60,edging,.001)
        for u in (.08,.87):
            paths('Woven lapel rim','Honey binding',[curve(lambda t:edging(u,t)+Vector((0,-.0009,0)),70)],.00075)
        for k in range(16):
            paths('Paired ear of rice','Champagne thread',[curve(lambda t:edging(.18+.64*t,(k+.14+.71*t)/16)+Vector((0,-.0009,0)),8)],.00055)
    mantle=next(o for o in bpy.context.scene.objects if o.name.startswith('Split cloud mantle'))
    old=surface(mantle,150,44)
    for s in [-1,1]:
        def stole(u,v):
            # Wrap the old clavicle contour, then extend over sleeve cap.
            angle=.19+.62*u if s<0 else .005+.19*u
            # Map to left/right shoulders separately around the neck circumference.
            angle=(.59+.36*u) if s<0 else (.05+.36*u)
            p=old(angle,min(v,.94))
            p.x+=s*.055*v**1.5
            p.z+=.013-.055*v**1.7+.008*cos(3*pi*u)*v
            p.y+=.018*(2*u-1)*v
            return p
        grid('Embroidered clavicle stole','Oxide silk',52,34,stole,.0025)
        lines=[]
        for v in [.86,.91,.98]:
            lines.append(curve(lambda u:stole(u,v)+Vector((0,0,.0025)),55))
        for k in range(13):
            for sgn in (-1,1):
                lines.append(curve(lambda t:stole((k+.5+sgn*.40*sin(pi*t))/13,.39+.45*t)+Vector((0,0,.003)),26))
        paths('Willow feather yoke','Champagne thread',lines,.0016)
def jacquard():
    from studio import ROOT
    image=bpy.data.images.load(str(ROOT/'art/source/art03/court-brocade.png'))
    image.colorspace_settings.name='Non-Color';image.pack()
    # Cut panels receive individual UVs with the warp running from shoulder/waist to hem.
    for obj in bpy.context.scene.objects:
        if obj.type!='MESH' or not obj.data.materials:continue
        mat=obj.data.materials[0]
        if mat.name not in ('Garnet','Oxide silk'):continue
        if obj.name.startswith('Crane court'):nu,nv,repeat=(170,86,(7,4))
        elif obj.name.startswith('Lined elbow'):nu,nv,repeat=(96,68,(3,2))
        elif obj.name.startswith('Brocade cuff'):nu,nv,repeat=(96,6,(4,.7))
        elif obj.name.startswith('Embroidered clavicle'):nu,nv,repeat=(52,34,(2,1.4))
        else:continue
        uv=obj.data.uv_layers.new(name='Jacquard cut')
        for loop in obj.data.loops:
            v,u=divmod(loop.vertex_index,nu+1)
            uv.data[loop.index].uv=(u/nu*repeat[0],v/nv*repeat[1])
    for name in ('Garnet','Oxide silk'):
        tree=M[name].node_tree;p=tree.nodes.get('Principled BSDF')
        uv=tree.nodes.new('ShaderNodeUVMap');uv.uv_map='Jacquard cut'
        tex=tree.nodes.new('ShaderNodeTexImage');tex.image=image
        tree.links.new(uv.outputs[0],tex.inputs[0])
        old=p.inputs['Base Color'].links[0].from_socket
        mix=tree.nodes.new('ShaderNodeMixRGB');mix.inputs[2].default_value=(.51,.267,.079,1)
        tree.links.new(tex.outputs[0],mix.inputs[0]);tree.links.new(old,mix.inputs[1])
        tree.links.new(mix.outputs[0],p.inputs['Base Color'])
        bump=tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.26;bump.inputs['Distance'].default_value=.00045
        if p.inputs['Normal'].is_linked:tree.links.new(p.inputs['Normal'].links[0].from_socket,bump.inputs['Normal'])
        tree.links.new(tex.outputs[0],bump.inputs['Height']);tree.links.new(bump.outputs[0],p.inputs['Normal'])

def sashes():
    for s in (-1,1):
        def ribbon(u,v):
            w=.038*(1-.22*v)
            x=s*(.134+.198*v+.080*sin(pi*v))+w*(2*u-1)
            y=-.155-.135*v-.034*sin(2*pi*v)+.011*sin(2*pi*u+4*v)
            z=1.081-.875*v+.052*v**2*(u-.5)+.013*sin(pi*v*2)
            return Vector((x,y,z))
        grid('Bias-cut ceremonial streamer','Oxide silk',20,80,ribbon,.0014)
        for u in (.028,.089,.92,.978):
            paths('Streamer edge couching','Honey binding',[curve(lambda t:ribbon(u,t)+Vector((0,-.001,0)),80)],.00115)
        for j in range(10):
            def sprig(t):
                return ribbon(.5+.35*sin(2*pi*t),(.35+j+.67*t)/10)+Vector((0,-.002,0))
            paths('Trailing scroll','Thread',[curve(sprig,32)],.0013)
