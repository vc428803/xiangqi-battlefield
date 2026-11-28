"""Portrait fitting in the existing anatomical cage; all dimensions in Blender metres."""
from math import exp, sin, cos, pi, radians
from random import Random
import bpy
from mathutils import Vector, Matrix
from studio import paths, material, M

def refine_face(body):
    pivot = Vector((0,-.025,1.535))
    rot = Matrix.Rotation(radians(-9),3,'Z') @ Matrix.Rotation(radians(3),3,'X')
    def world(p):
        return pivot + rot @ (Vector(p)-pivot)
    # Correctives are relative to the preceding portrait key, independently adjustable.
    previous = body.data.shape_keys.key_blocks[-1]
    key = body.shape_key_add(name='Art03 | jaw, nasal bridge and lip planes', from_mix=False)
    key.relative_key = previous
    for dest, source in zip(key.data, previous.data):
        p = pivot + rot.inverted() @ (source.co-pivot)
        x,y,z = p
        dest.co = source.co
        if y > -.065 or not 1.55 < z < 1.72:
            continue
        def field(cx,cz,wx,wz):
            return exp(-((abs(x)-cx)/wx)**2-((z-cz)/wz)**2)
        delta=Vector(((-1 if x<0 else 1)*(.0035*field(.055,1.597,.023,.028)-.0025*field(.018,1.642,.010,.012)),
                      -.004*field(.033,1.691,.028,.010)-.0045*field(0,1.653,.009,.027)
                      -.0028*field(.011,1.627,.008,.009)+.003*field(.05,1.623,.020,.020)
                      -.003*field(.01,1.599,.015,.004)-.0035*field(0,1.579,.024,.013),0))
        dest.co += rot @ delta
    key.value=1
    bpy.context.view_layer.update()
    ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    def surface(x,z,offset):
        hit,pt,normal,_=ev.ray_cast(world((x,-.44,z)),rot @ Vector((0,1,0)))
        if not hit:
            raise ValueError(f'Facial guide outside cage at {x}, {z}')
        return pt + normal*offset
    rng=Random(9043)
    material('Sable beard',(.024,.013,.009),.60)
    material('Silver beard',(.116,.074,.044),.58)
    dark,light=[],[]
    for ob in bpy.context.scene.objects:
        if ob.name.startswith(('Brushed brow','Brow hairs')):
            ob.hide_render=True
    for s in (-1,1):
        for j in range(220):
            u=rng.random();wid=.0025*(1-.60*u)
            x=s*(.010+.042*u)
            z=1.690+.0075*sin(2.25*u)-.0018*u+rng.uniform(-wid,wid)
            span=.0028+.004*u+rng.uniform(0,.0018)
            pts=[surface(x+s*span*t,z+.003*(1-u)*t+.0007*sin(pi*t)-.002*u*t,.0010+.0006*sin(pi*t)) for t in (0,.2,.4,.6,.8,1)]
            dark.append(pts)
    for s in (-1,1):
        for j in range(530):
            u=rng.random()
            x=s*(.0004+.023*u)
            z=1.620-.009*u**1.6+.003*rng.gauss(0,.66)*(1-.5*u)
            length=.002+.006*u+rng.uniform(0,.007)
            pts=[]
            for k in range(9):
                t=k/8
                pts.append(surface(x+s*length*t,z-(.0005+.006*u)*t-.002*t*t,.00045+.0008*sin(pi*t)))
            (light if j%16==0 else dark).append(pts)
    # A short chin beard follows the jaw above its tip and tapers freely underneath.
    for j in range(1350):
        x=rng.uniform(-.030,.030)
        u=abs(x)/.030
        z=1.583+.012*u+rng.gauss(0,.0048)
        root=surface(x,z,.0007)
        length=(.007+.031*(1-u)**.85)*rng.uniform(.35,1.12)
        pts=[root+rot@Vector((-x*.5*t+.0008*sin(5*t+j)*t,-.006*sin(pi*t)+.007*t*t,-length*t)) for t in [k/10 for k in range(11)]]
        (light if j%14==0 else dark).append(pts)
    # Soft transitional stubble breaks up the hard perimeter of both beard lobes.
    stubble=[]
    for j in range(440):
        s=rng.choice((-1,1));u=rng.random()
        x=s*(.024+.039*u)
        z=1.582+.032*u+rng.gauss(0,.0055)
        a=surface(x,z,.00035)
        stubble.append([a,a+rot@Vector((s*.00015,-.00025,-rng.uniform(.0004,.0017)))])
    material("Soft beard shadow",(.12,.065,.042),.67)
    paths("Transition whiskers","Soft beard shadow",stubble,.00012)
    crease_mat=material('Warm dermal recess',(.27,.125,.085),.62)
    creases=[]
    for s in (-1,1):
        for offset in (.0,.003):
            creases.append([surface(s*(.018+.028*t),1.668+.0015*t-.0027*sin(pi*t)-offset,.00012) for t in [i/36 for i in range(37)]])
        for j in range(3):
            creases.append([surface(s*(.045+.013*t),1.676-.0017*j-.0025*j*t,.00014) for t in [i/23 for i in range(24)]])
    folds=paths('Lower eyelid and lateral expression creases',crease_mat.name,creases,.00030)
    for spline in folds.data.splines:
        for j,p in enumerate(spline.points):p.radius=.07+.75*sin(pi*j/(len(spline.points)-1))**.8
    complexion=body.data.color_attributes['Complexion']
    for vertex in body.data.vertices:
        x,y,z=vertex.co
        if y<-.065 and 1.55<z<1.74:
            def patch(cx,cz,wx,wz):
                return exp(-((abs(x)-cx)/wx)**2-((z-cz)/wz)**2)
            orbit=patch(.031,1.672,.024,.012)
            cheek=patch(.044,1.647,.023,.014)
            nose=patch(.010,1.631,.015,.010)
            lip=patch(.008,1.606,.024,.005)
            chin=patch(0,1.583,.034,.016)
            r,g,b,a=complexion.data[vertex.index].color
            complexion.data[vertex.index].color=(r*(1-.25*orbit-.10*chin),g*(1-.27*orbit-.13*cheek-.18*nose-.28*lip-.12*chin),b*(1-.20*orbit-.12*cheek-.15*nose-.14*lip-.12*chin),a)
    # Named selection sets allow local sculpting without a detachable neck seam.
    for name,select in [('Art03 | head',lambda x,y,z:z>1.53),('Art03 | right hand',lambda x,y,z:x<-.35 and z<.97),('Art03 | left hand',lambda x,y,z:x>.35 and z<.97)]:
        group=body.vertex_groups.new(name=name)
        group.add([v.index for v in body.data.vertices if select(*v.co)],1.0,'REPLACE')
    for name,mat,hairs in [('Mandarin moustache and chin brush','Sable beard',dark),('Warm beard filaments','Silver beard',light)]:
        ob=paths(name,mat,hairs,.00041)
        for spline in ob.data.splines:
            for i,p in enumerate(spline.points):
                t=i/(len(spline.points)-1)
                p.radius=(.62+.48*sin(pi*t))*(1-.94*t**2)
    # Irises sit inside the existing limbus. Streaks stay attached to each eye's orientation.
    for eye in [o for o in bpy.context.scene.objects if o.name.split('.')[0]=='Iris']:
        mesh=eye.data
        for idx,c in enumerate([(.100,.044,.013),(.052,.025,.012),(.134,.061,.016)]):
            mat=M.get('Amber ray '+str(idx)) or material('Amber ray '+str(idx),c,.32)
            mesh.materials.append(mat)
        for face in mesh.polygons:
            co=face.center
            from math import atan2
            band=(sin(31*atan2(co.z,co.x))+sin(51*atan2(co.z,co.x)))*.5
            face.material_index=1+(0 if band<-.15 else 1 if band<.48 else 2)
def skin_study(body):
    from studio import ROOT
    # Use rest anatomy landmarks, so the partial projection deforms with the mesh.
    uv=body.data.uv_layers.new(name='Portrait tissue')
    for loop in body.data.loops:
        x,y,z=body.data.vertices[loop.vertex_index].co
        if y<-.042 and 1.54<z<1.78 and abs(x)<.080:
            uv.data[loop.index].uv=((600+x*3970)/1200,1-(637+(1.6771-z)*3870)/1312)
        else:uv.data[loop.index].uv=(.01,.01)
    tree=M['Skin'].node_tree
    p=tree.nodes.get('Principled BSDF')
    tex=tree.nodes.new('ShaderNodeTexImage');tex.label='Localised albedo residual | de-lit'
    im=bpy.data.images.load(str(ROOT/'.local-ai/art03/skin-frequency.png'))
    im.colorspace_settings.name='Non-Color';im.pack();tex.image=im
    coords=tree.nodes.new('ShaderNodeUVMap');coords.uv_map='Portrait tissue'
    tree.links.new(coords.outputs[0],tex.inputs[0])
    old=p.inputs['Base Color'].links[0].from_socket
    mix=tree.nodes.new('ShaderNodeMixRGB');mix.blend_type='OVERLAY';mix.inputs[0].default_value=.80
    tree.links.new(old,mix.inputs[1]);tree.links.new(tex.outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],p.inputs['Base Color'])
    bump=tree.nodes.new('ShaderNodeBump');bump.inputs['Distance'].default_value=.00034;bump.inputs['Strength'].default_value=.25
    tree.links.new(p.inputs['Normal'].links[0].from_socket,bump.inputs['Normal'])
    tree.links.new(tex.outputs[0],bump.inputs['Height']);tree.links.new(bump.outputs[0],p.inputs['Normal'])
