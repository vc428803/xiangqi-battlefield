from math import exp
from studio import *
from portrait import new_rotations, gaussian
from anatomy import smooth, shoulder, elbow, wrist

def displace(ob,fn):
    world=ob.matrix_world.copy();local=world.inverted()
    if ob.type=='MESH':
        for v in ob.data.vertices:v.co=local@fn(world@v.co)
    elif ob.type=='CURVE':
        for spline in ob.data.splines:
            for pt in spline.points:
                pt.co=(*(local@fn(world@pt.co.xyz)),pt.co.w)

def skirt(p,outer):
    x,y,z=p
    drop=max(0,1-min(1,z/1.10))
    a=math.atan2(y,x)
    # Three cloth gathers originate at the sash and open toward the ground.
    pleat=0
    for phi in [-2.39,-.89,1.45]:
        offset=math.atan2(sin(a-phi-.28*drop),cos(a-phi-.28*drop))
        pleat+=.043*exp(-(offset/(.09+.11*drop))**2)-.022*exp(-((offset-.18)/.12)**2)
    radial=drop*(.037+pleat)+.011*gaussian(z-.99,.07)*cos(6*a)
    if outer:radial+=.083*drop**1.6
    return Vector((x+radial*cos(a)-(.097 if outer else .025)*drop**1.9,
                   y+radial*sin(a)+(.045*max(0,sin(a))-.069*max(0,-sin(a)) if outer else -.073*max(0,-sin(a)))*drop**2,
                   z+(.038*(1+cos(a+.4))*drop**2 if outer else -.011*drop**3)))

def robes():
    cloth=next(c for c in bpy.data.collections if c.name.startswith('02'))
    for ob in list(cloth.objects):
        name=ob.name
        if any(name.startswith(x) for x in ['Cut shoulder','Shoulder binding']):
            bpy.data.objects.remove(ob,do_unlink=True);continue
        if any(name.startswith(x) for x in ['Hanging','Gathered','Sleeve woven','Cuff sprig']):
            bpy.data.objects.remove(ob,do_unlink=True)
        elif any(name.startswith(x) for x in ['Crane court','Pearl silk','Woven border','Embroidered','Climbing','Cloud braid','Mantle piping']):
            # Blender numbers the second (outer) set of trims after the ivory set.
            tail=int(name.rsplit('.',1)[1]) if '.' in name and name.rsplit('.',1)[1].isdigit() else 0
            outer=name.startswith(('Crane','Cloud','Mantle')) or (name.startswith('Woven') and tail>=3) or (name.startswith('Climbing') and tail>=2) or (name.startswith('Embroidered') and tail>=1)
            displace(ob,lambda p:skirt(p,outer))
        elif name.startswith(('Court shoe','Stitched sole')):
            ob.scale.x*=1.16;ob.scale.y*=1.30;ob.scale.z*=1.07;ob.location.y+=.014
        elif name.startswith(('Pendant tassels','Carved tally','Knotted silk')):
            displace(ob,lambda p:Vector((p.x,p.y+.046*smooth((1.07-p.z)/.16),p.z)))
    for s in [-1,1]:
        a,b=new_rotations(s)
        root=shoulder(s);joint=root+a@(elbow(s)-root);end=joint+a@b@(wrist(s)-elbow(s))
        # A rounded elbow rail follows the bones; the cloth is suspended from its upper edge.
        for outer in [False,True]:
            def sleeve(u,v):
                t=v*(.94 if outer else .99)
                f=smooth((t-.38)/.26)
                upper=root+(joint-root)*t*2
                lower=joint+(end-joint)*(2*t-1)
                p=upper.lerp(lower,f)
                axis=(joint-root).lerp(end-joint,f).normalized()
                n=axis.cross(Vector((0,0,1))).normalized()
                up=n.cross(axis).normalized()
                a0=T*u
                compression=.012*exp(-((t-.53)/.14)**2)*cos(40*t+2*cos(a0))
                radius=.083+.026*t+.016*outer+compression
                hang=.032+.17*t**1.7
                return p+n*radius*cos(a0)+up*(radius+hang)*sin(a0)-Vector((0,0,hang*.90))
            grid('Lined elbow sleeve','Garnet' if outer else 'Ivory',96,68,sleeve,.0035)
            for v in [.89,.923,.982]:
                paths('Folded cuff binding','Thread',[curve(lambda u:sleeve(u,v),120)],.0019)
    # An open shoulder mantle supported on the clavicles, split below the breastbone.
    def cape(u,v):
        a=-pi/2+.57+(T-1.14)*u
        width=.081+.216*v
        tuck=.018*v*sin(6*a+.75*v)*(.6+.4*cos(a))
        return Vector(((width+tuck)*cos(a),-.008+(.087+.110*v+tuck)*sin(a),
                       1.552-.030*v-.074*v*v-.168*v*v*abs(sin(a))+.012*v*cos(a)))
    grid('Split cloud mantle','Plum',150,44,cape,.003)
    for v in [.88,.94,.99]:
        paths('Mantle selvage','Thread',[curve(lambda u:cape(u,v),150)],.0017)
    for j in range(34):
        def motif(t):
            return cape((j+.50+.31*cos(T*t))/34,.77+.09*sin(T*t)+.012*sin(2*T*t))
        paths('Cloud seed brocade','Thread',[curve(motif,27)],.00115)

def finishes():
    for matname,rough,spec in [('Skin',.52,.30),('Ivory',.54,.24),('Garnet',.58,.22),('Gold',.36,.38),('Jade',.27,.34),('Basalt',.64,.25),('Thread',.47,.28)]:
        tree=M[matname].node_tree;p=tree.nodes.get('Principled BSDF')
        p.inputs['Specular IOR Level'].default_value=spec
        noise=tree.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=135 if matname=='Skin' else 26
        ramp=tree.nodes.new('ShaderNodeValToRGB')
        for pt,value in zip(ramp.color_ramp.elements,[rough-.13,rough+.13]):pt.color=(value,value,value,1)
        tree.links.new(noise.outputs['Fac'],ramp.inputs[0]);tree.links.new(ramp.outputs[0],p.inputs['Roughness'])
        if matname in ['Ivory','Garnet']:
            anisotropy=next((socket for socket in p.inputs if 'Anisotrop' in socket.name and 'Rotation' not in socket.name),None)
            if anisotropy:anisotropy.default_value=.33
            tex=tree.nodes.new('ShaderNodeTexWave');tex.inputs['Scale'].default_value=185;tex.inputs['Distortion'].default_value=1.7
            bump=tree.nodes.new('ShaderNodeBump');bump.inputs['Distance'].default_value=.00028;bump.inputs['Strength'].default_value=.16
            tree.links.new(tex.outputs['Fac'],bump.inputs['Height']);tree.links.new(bump.outputs[0],p.inputs['Normal'])
        if matname=='Skin':p.inputs['Subsurface Weight'].default_value=.15;p.inputs['Subsurface Scale'].default_value=.005
    for key,value in [('Garnet',(.21,.018,.020)),('Ivory',(.72,.57,.39)),('Plum',(.098,.019,.022)),('Basalt',(.039,.091,.081))]:
        ramp=next(n for n in M[key].node_tree.nodes if n.type=='VALTORGB')
        for stop,scale in zip(ramp.color_ramp.elements,[.40,1.12]):stop.color=(*(x*scale for x in value),1)
    for j in range(12):
        a=T*j/12
        def leaf(t):
            r=.25+.012*sin(pi*t);angle=a+.12*(t-.5)
            return (r*cos(angle),.188,1.647+r*sin(angle))
        paths('Chased solar leaves','Bronze',[curve(leaf,23)],.0017)
    for j in range(52):
        def carving(t):
            a=T*(j+t)/52
            return (.442*cos(a),.442*sin(a),-.084+.008*sin(T*t))
        paths('Stone wave inlay','Bronze',[curve(carving,21)],.0014)
