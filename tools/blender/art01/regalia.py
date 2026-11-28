from studio import *

def coiffure():
    cx,cy,cz=0,-.042,1.688
    def scalp(u,v):
        a=T*u
        hairline=-.41-.78*sin(a)+.075*cos(3*a)+.065*cos(2*a)
        b=hairline+(pi/2-hairline)*v
        return Vector((.095*cos(b)*cos(a),cy+.108*cos(b)*sin(a),cz+.124*sin(b)))
    grid('Brushed hairline','Hair',144,45,scalp,.002)
    rng=random.Random(26)
    strands=[]
    for i in range(290):
        phase=rng.random();strands.append(curve(lambda t:scalp((i/290+.075*t+.009*sin(3*t+phase))%1,.007+.91*t)+Vector((0,0,.00045)),48))
    paths('Combed scalp fibres','Hair glint',strands,.00023)
    # Overlapping tapered tresses sweep from the occiput over the back, with two face-framing locks.
    for j in range(24):
        s=-1 if j%2==0 else 1;k=j//2;phase=k*.59
        def lock(u,t):
            a=T*u;w=(.013+.009*sin(pi*t))*(1-.975*t**3)
            x=s*(.018+.001*k+(.031+.004*k)*sin(pi*t)+(.035+.003*k)*t)+.029*sin(5*t+phase)*t
            y=.021+.09*sin(t*pi*.62)+.10*t+.004*k*t
            return Vector((x+w*cos(a),y+.0055*(1-t)*sin(a),1.789-(.41+.014*k+.04*sin(phase))*t))
        grid('Silk hair tress','Hair',12,44,lock)
        paths('Tress strands','Hair glint',[curve(lambda t:lock(q,t),42) for q in [.07,.22,.38]],.00036)
    for s in [-1,1]:
        pts=[(s*.055,-.119,1.729),(s*.076,-.103,1.702),(s*.082,-.091,1.653),(s*.073,-.09,1.619),(s*.066,-.089,1.596)]
        def side_lock(u,t):
            b=min(3,int(t*4));centre=Vector(pts[b]).lerp(Vector(pts[b+1]),t*4-b)
            radius=.0038*(1-.994*t*t)
            return centre+Vector((radius*cos(T*u),radius*.7*sin(T*u),0))
        grid('Tapered temple lock','Hair',12,55,side_lock)
    bead('Bound topknot','Hair',(0,-.006,1.815),(.052,.045,.052))
    for j in range(3):circle('Coronet band','Gold',(0,-.006,1.810+j*.009),.049-j*.002,.0022)
    for j in range(7):
        a=T*j/7
        def petal(t):
            r=.042-.032*t+.012*sin(pi*t)
            return (r*cos(a+.22*sin(T*t)),r*sin(a+.22*sin(T*t))-.006,1.827+.079*t)
        paths('Kingfisher crown leaf','Gold',[curve(petal,40)],.0028)
    bead('Crown finial','Jade',(0,-.006,1.908),(.010,.010,.017))

def nimbus():
    origin=(0,.193,1.647)
    for r,w,m in [(.23,.0023,'Gold'),(.237,.004,'Bronze'),(.242,.0023,'Halo'),(.256,.0014,'Gold')]:
        circle('Astral nimbus',m,origin,r,w,True)
    x,y,z=origin
    for j in range(24):
        a=T*j/24
        def ray(t):
            d=.241+.022*sin(pi*t);aa=a+.033*(2*t-1)
            return (d*cos(aa),y,d*sin(aa)+z)
        paths('Nimbus cloud chasing','Thread',[curve(ray,18)],.0015)
        if j%3==0:
            bead('Eight celestial stations','Jade',(.249*cos(a),y,.249*sin(a)+z),(.006,.004,.006))
    paths('Zenith needle','Halo',[[(0,y,z+.24),(-.008,y,z+.261),(0,y,z+.287),(.008,y,z+.261),(0,y,z+.24)]],.0024)

def plinth():
    profile=[(-.155,.426),(-.148,.449),(-.138,.457),(-.124,.457),(-.115,.435),(-.101,.432),(-.093,.441),(-.066,.441),(-.060,.434),(-.044,.433),(-.036,.451),(-.023,.457),(-.013,.449),(-.008,.426)]
    for (z,r),(zz,rr) in zip(profile,profile[1:]):
        mat='Bronze' if z in [-.148,-.124,-.036] else 'Gold' if z in [-.138,-.066,-.023] else 'Basalt'
        grid('Turned nephrite dais',mat,160,1,lambda u,v:((r+(rr-r)*v)*cos(T*u),(r+(rr-r)*v)*sin(T*u),z+(zz-z)*v))
    grid('Stone inlay','Basalt',160,12,lambda u,v:(.426*v*cos(T*u),.426*v*sin(T*u),-.008))
    for r in [.342,.349,.402,.411]:circle('Inlaid ritual circle','Bronze',(0,0,-.007),r,.0014)
    paths('Stone cloud relief','Thread',[curve(lambda t:((.382+.012*sin(T*t))*cos(T*(j+t)/40),(.382+.012*sin(T*t))*sin(T*(j+t)/40),-.006),24) for j in range(40)],.0013)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,-.432,-.082))
    o=bpy.context.object;o.name='Engraved office tablet';o.dimensions=(.266,.032,.083);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(M['Bronze'])
    bevel=o.modifiers.new('Cast edge','BEVEL');bevel.width=.011;bevel.segments=4
    pts=[(-.116,-.45,-.11),(-.126,-.45,-.10),(-.126,-.45,-.065),(-.115,-.45,-.052),(.115,-.45,-.052),(.126,-.45,-.065),(.126,-.45,-.10),(.116,-.45,-.11),(-.116,-.45,-.11)]
    paths('Tablet rim','Gold',[pts],.002)
    from pathlib import Path
    font=next((x for x in [Path('C:/Windows/Fonts/mingliu.ttc'),Path('C:/Windows/Fonts/msjh.ttc')] if x.exists()),None)
    if font:
        cu=bpy.data.curves.new('Master inscription','FONT');cu.body='掌 門';cu.font=bpy.data.fonts.load(str(font));cu.size=.044;cu.align_x='CENTER';cu.align_y='CENTER';cu.extrude=.0007
        text=bpy.data.objects.new('掌門',cu);bpy.context.collection.objects.link(text);text.location=(0,-.453,-.08);text.rotation_euler.x=pi/2;cu.materials.append(M['Gold'])
        bpy.context.view_layer.objects.active=text;text.select_set(True);o.select_set(False);bpy.ops.object.convert(target='MESH')
        # The inscription now consists of editable mesh outlines.
        for loaded in list(bpy.data.fonts):
            if loaded.filepath:bpy.data.fonts.remove(loaded,do_unlink=True)
