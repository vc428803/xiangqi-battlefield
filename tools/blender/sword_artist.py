"""Original swordswoman in a three-quarter guard, Blender Z up and front -Y."""
from math import pi,sin,cos
from mathutils import Vector
import workshop as w
from wanderer import rings
T=2*pi
robe='BladeSilk'
trim='SwordFacing'
silver='SwordFittings'
metal='WhettedSteel'
dark='Raven'
skin='Sienna'
wood='RosewoodCase'
jade='MossJade'
mist='EdgeMist'
pigments=[metal,dark,skin,wood,jade]
anchors={'LeftFlight':(-.115,.078,.48),'RightFlight':(.122,.084,.50)}

def line(part,mat,pts,r=.002):
    w.tube(part,mat,pts,r,8)

def dress():
    # Weight over the rear leg, open sweeping coat on the left.
    def skirt(u,v):
        a=T*u
        folds=1+.105*cos(12*a+2*v)*(1-v)
        sweep=(1-v)**1.6
        return (.015-.036*sweep+(.062+.071*sweep)*folds*cos(a),
                .003+.025*sweep+(.045+.042*sweep)*folds*sin(a),
                .042+.33*v+.074*sweep*max(0,-sin(a+.55))**3)
    w.surface('Sword robe',robe,88,34,skirt)
    line('Hem stitch',silver,[skirt(i/88,0) for i in range(89)],.0017)
    rings('Jacket',robe,[(.013,.003,.341,.069,.049),(.014,.002,.398,.055,.039),
          (.009,-.001,.481,.072,.048),(.001,.003,.528,.085,.041),(-.004,.003,.55,.031,.026)],56,30,7,.065)
    for s in (-1,1):
        def facing(u,v):
            return (-.006+s*(.035-.078*v)+.017*(u-.5),-.028-.024*sin(pi*v)-.009*v-(.004 if s<0 else 0),
                    .55-(.14 if s<0 else .085)*v)
        w.surface('Crossed collar',trim,8,20,facing)
        line('Collar seam',silver,[facing(0,i/20) for i in range(21)],.0012)
        def split(u,v):
            return (.012+s*(.032+.035*v)+.028*(u-.5)-.04*v*v,-.046-.017*v+.009*sin(T*u+v)*v,.366-.274*v+.024*v*u)
        w.surface('Tabards',trim,14,26,split)
        line('Tabard piping',silver,[split(0,i/24) for i in range(25)],.0012)
        x=.054*s
        rings('Boots',dark,[(x,-.023*s,.011,.024,.03),(x,-.022*s,.03,.028,.045),
              (x,-.015*s,.114,.024,.023),(x*.82,0,.17,.031,.028)],m=16)
    rings('Knotted sash',trim,[(.013,.002,.355,.068,.05),(.014,.002,.371,.067,.048),(.014,.001,.384,.063,.045)],m=7)
    w.oval('Jade pendant',jade,-.052,-.042,.311,.01,.018,.0035)
    line('Pendant chain',silver,[(-.049,-.035,.367),(-.055,-.042,.344),(-.052,-.042,.329)],.0015)

def sleeves():
    for s in (-1,1):
        shoulder=Vector((.005+s*.069,.002,.511))
        elbow=Vector((-.14,.009,.413) if s<0 else (.122,-.031,.447))
        wrist=Vector((-.096,-.072,.403) if s<0 else (.171,-.11,.483))
        def skinning(u,v):
            t=1-v
            p=shoulder*(1-t)**2+2*elbow*t*(1-t)+wrist*t*t
            axis=((elbow-shoulder)*(1-t)+(wrist-elbow)*t).normalized()
            normal=axis.cross(Vector((0,1,0))).normalized()
            lateral=axis.cross(normal)
            a=T*u; radius=.031+.012*sin(pi*t)-.009*t
            return p+normal*radius*cos(a)+lateral*radius*sin(a)-Vector((0,0,.025*t*t*(1-cos(a))))
        w.surface('Sleeves',robe,38,24,skinning)
        line('Cuff band',trim,[skinning(i/40,0) for i in range(41)],.003)
        w.ell('Shoulder',robe,shoulder,(.034,.034,.034),20)
        hand=wrist+Vector((.005*s,-.01,.004))
        w.ell('Hands',skin,hand,(.014,.016,.017),20)
        for i in range(4):
            p=hand+Vector((.005*(i-1.5),-.01,.002))
            line('Fingers',skin,[p,p+Vector((0,-.01,-.004)),p+Vector((-.003*s,-.011,-.012))],.0028)

def head():
    rings('Neck',skin,[(-.006,0,.531,.021,.02),(-.009,0,.585,.019,.019)],m=6)
    rings('Face',skin,[(-.01,-.011,.566,.009,.012),(-.011,-.008,.575,.023,.024),(-.013,-.003,.592,.03,.029),
          (-.014,-.002,.613,.037,.034),(-.014,.001,.64,.034,.035),(-.014,.002,.661,.019,.024)],52,27)
    for s in (-1,1):
        x=-.014+s*.015
        line('Eye line',dark,[(x-s*.008,-.033,.613),(x,-.036,.616),(x+s*.009,-.031,.618)],.0014)
        line('Brow',dark,[(x-s*.01,-.033,.622),(x,-.035,.625),(x+s*.009,-.029,.628)],.0017)
    w.ell('Nose',skin,(-.014,-.033,.607),(.0055,.008,.013),16)
    line('Lips',wood,[(-.022,-.031,.586),(-.014,-.033,.585),(-.006,-.03,.587)],.0013)
    def hair(u,v):
        a=T*u;b=(.10-.41*sin(a)+.12*cos(2*a))*(1-v)+pi*.5*v
        return -.014+.041*cos(b)*cos(a),.003+.041*cos(b)*sin(a),.615+.057*sin(b)
    w.surface('Hair',dark,56,20,hair)
    w.ell('High knot',dark,(-.015,.027,.671),(.024,.027,.023))
    line('Jade pin',jade,[(-.054,.019,.666),(.018,.037,.682),(.028,.04,.688)],.003)
    # Wind-swept ponytail and two separated locks, tapered all the way to their tips.
    for i in range(5):
        dx=.004*i
        rings('Ribbon hair',dark,[(-.115+dx,.125,.459+i*.005,.002,.002),
              (-.102+dx,.102,.49,.01,.006),(-.063+dx,.087,.57,.012,.009),
              (-.043+dx,.054,.634,.014,.009),(-.017+dx,.035,.666,.009,.006)],20,22)
    for s in [-1,1]:
        line('Temple hair',dark,[(-.014+s*.018,-.03,.649),(-.014+s*.034,-.024,.626),
            (-.014+s*.035,-.02,.602),(-.014+s*.027,-.026,.582)],.0025)

def sword(part,root,tip,flying):
    root=Vector(root);direction=(Vector(tip)-root).normalized();length=(Vector(tip)-root).length
    across=Vector((direction.z,0,-direction.x)).normalized()
    depth=direction.cross(across)
    def p(t,x=0,y=0):return root+direction*t+across*x+depth*y
    line(part,dark,[p(-.035),p(.01)],.0048)
    for j in range(4):line(part,silver,[p(-.031+j*.008,-.004),p(-.028+j*.008,.004)],.0012)
    guard=.024 if flying else .031
    line(part,silver,[p(.018,-guard),p(.009,-guard*.62),p(.011),p(.009,guard*.62),p(.018,guard)],.0036)
    def facet(u,v):
        k=round(u*4)%4
        width=(.01 if flying else .0125)*(1-.25*v)*min(1,(1-v)*7)
        return p(.014+(length-.014)*v,width*cos(k*pi/2),.0034*sin(k*pi/2)*(1-v))
    w.surface(part,metal,4,18,facet,False)
    line(part,mist if flying else silver,[p(.026,0,-.0038),p(length*.74,0,-.002)],.0012)
    w.ell(part,jade,p(-.037),(.006,.006,.007),12)

def arms():
    sword('Hand sword',(.177,-.117,.49),(.301,-.15,.698),False)
    sword('LeftFlight',anchors['LeftFlight'],(-.217,.081,.805),True)
    sword('RightFlight',anchors['RightFlight'],(.216,.101,.795),True)
    a=Vector((-.076,.057,.306));b=Vector((.084,.073,.617))
    line('Scabbard',wood,[a,b],.014)
    for t in [.02,.18,.73,.94]:
        w.ell('Case furniture',silver,a.lerp(b,t),(.017,.018,.009),12)
    line('Case sling',trim,[(-.054,-.025,.5),(-.078,.009,.515),(-.034,.074,.51),(.057,.056,.373)],.007)

def build():
    w.texture(w.material(robe,(.79,.78,.72),.68),512,True)
    w.material(trim,(.56,.47,.39),.64)
    w.material(silver,(.63,.61,.54),.38,.68)
    for n,c,r,m in [(metal,(.45,.57,.61),.29,.7),(dark,(.021,.026,.033),.38,.03),
        (skin,(.70,.424,.31),.59,0),(wood,(.21,.096,.065),.56,.12),(jade,(.13,.35,.30),.34,.1)]:
        w.material(n,c,r,m)
    w.material(mist,(.20,.55,.57),.31,.12,.5)
    dress();sleeves();head();arms();w.finish()
