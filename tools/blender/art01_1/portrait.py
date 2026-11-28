from math import exp, radians, sqrt
from mathutils import Matrix
from studio import *
from anatomy import shoulder, elbow, wrist, rotations, smooth

def gaussian(x, width):
    return exp(-(x / width) ** 2)

def sculpt(body):
    body.shape_key_add(name='Art01 anatomical base')
    key = body.shape_key_add(name='Mature face and articulation')
    pigment = body.data.color_attributes['Complexion']
    for i, vertex in enumerate(key.data):
        x,y,z = vertex.co
        a = abs(x)
        s = -1 if x<0 else 1
        if z>1.55 and y<-.055:
            def field(cx,cz,wx,wz):
                return gaussian(a-cx,wx)*gaussian(z-cz,wz)
            # Positive relief of brow, nasal dorsum, malar apex, philtrum and chin.
            relief = (.006*field(.027,1.694,.025,.010)
                      + .006*field(0,1.660,.009,.034)
                      + .004*field(.013,1.628,.008,.007)
                      + .005*field(.047,1.655,.021,.013)
                      - .004*field(.047,1.624,.026,.024)
                      + .004*field(.007,1.609,.012,.005)
                      + .003*field(0,1.600,.019,.004)
                      + .005*field(0,1.579,.029,.011))
            vertex.co.y -= relief
            vertex.co.x += s*(.002*field(.062,1.605,.016,.023)-.002*field(.019,1.633,.007,.008))
            vertex.co.z += .0022*field(.024,1.606,.010,.010)*(1+.35*s)
            socket=field(.032,1.679,.021,.012)
            beard=field(.02,1.586,.045,.020)
            r,g,b,_=pigment.data[i].color
            pigment.data[i].color=(r*(.94-.17*socket-.18*beard),g*(.90-.14*socket-.10*beard),b*(.86-.13*socket),1)
        if a>.071 and 1.625<z<1.695 and -.06<y<.02:
            vertex.co.x += s*.0025*gaussian(z-1.655,.019)*gaussian(y+.031,.014)
        if a>.32 and z<.97:
            # Rest hand points down. Flex continuously around the proximal and distal knuckles.
            along=max(0,.904-z)
            flex=(.24+.54*smooth((y+.10)/.095))*(1 if s<0 else 1.25)
            vertex.co.x-=s*(along*flex+max(0,.858-z)*.44)
            vertex.co.y+=along*.15*sin((y+.07)*30)
            pivot=wrist(s)
            angle=(1.45 if s<0 else -.39)*smooth((.987-z)/.094)
            vertex.co=pivot+Matrix.Rotation(angle,3,(wrist(s)-elbow(s)).normalized())@(vertex.co-pivot)
    key.value=1
    return key

def new_rotations(s):
    y=Matrix.Rotation
    return (y(.49 if s<0 else -.04,3,'Y') @ y(-.20 if s<0 else -.12,3,'X'),
            y(.91 if s<0 else -.54,3,'Y') @ y(-.78 if s<0 else -.43,3,'X'))

def cloth_pose(s,p):
    a,b=rotations(s); c,d=new_rotations(s)
    root=shoulder(s); joint=root+a@(elbow(s)-root)
    axis=(joint-root).normalized()
    along=(p-root).dot(axis)
    upper=c@a.inverted()
    lower=c@d@b.inverted()@a.inverted()
    new_joint=root+upper@(joint-root)
    weight=smooth((along-.19)/.17)
    return (root+upper@(p-root)).lerp(new_joint+lower@(p-joint),weight)

def eyelids(body):
    evaluated=body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    def surface(x,z):
        hit,p,_,_=evaluated.ray_cast(Vector((x,-.5,z)),Vector((0,1,0)))
        return p.y if hit else -.123
    for s in [-1,1]:
        brow=[]
        for j in range(110):
            def hair(t):
                u=(j+5*t)/115
                x=s*(.012+.043*u)
                z=1.692+.006*u+.003*sin(pi*u)-.004*u*u+.003*t*(1-u)+.0006*sin(5*j)
                return (x,surface(x,z)-.00065,z)
            brow.append(curve(hair,9))
        paths('Brushed brow','Hair',brow,.00062)
        for upper in [True,False]:
            def lid(u,v):
                x=s*(.016+.027*u)
                taper=sin(pi*u)**.64
                mid=1.676+.0025*u+.00065*s
                edge=mid+(.0034 if upper else -.0032)*taper
                z=edge+(1 if upper else -1)*v*(.010 if upper else .009)*taper
                globe=-.1165-sqrt(max(0,.0133**2-(abs(x)-.02982)**2-(edge-1.6771)**2))
                y0=min(globe-.0009,surface(x,edge)-.0007)
                return (x,y0*(1-v)+(surface(x,z)+.0018)*v-.00055*sin(pi*v)*taper,z)
            ob=grid('Orbital lid fold','Skin',60,10,lid,.00045)
            # Newly fitted lids use a uniform complexion in the same skin shader.
            attr=ob.data.color_attributes.new(name='Complexion',type='FLOAT_COLOR',domain='POINT')
            for d in attr.data:d.color=(.92,.82,.79,1)
            if upper:
                paths('Upper lash roots','Hair',[curve(lambda u:lid(.06+.90*u,.02),50)],.00038)
        bead('Medial canthus','Lip',(s*.0166,surface(s*.0166,1.676)-.0005,1.676),(.0016,.0012,.0013))
