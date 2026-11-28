"""Itinerant herb gatherer with a split travelling coat and plaited bamboo rain hat."""
from math import sin,cos,pi
from mathutils import Vector
import workshop as w

T=2*pi
fabric='Hemp'
straw='Bamboo'
dark='Indigo'
wood='Boxwood'
skin='Sunworn'
cord='Twine'
metal='PilgrimClasp'
ink='BlackTea'
pigments=[straw,dark,wood,skin,cord,ink]

def rings(part,mat,rows,n=40,m=24,folds=0,strength=0):
    def point(u,v):
        t=v*(len(rows)-1);i=min(int(t),len(rows)-2);k=t-i
        x,y,z,rx,ry=[a*(1-k)+b*k for a,b in zip(rows[i],rows[i+1])]
        a=u*T
        pleat=1+strength*cos(folds*a+.9*v+.4*sin(2*a))*(1-.55*v)
        return x+rx*pleat*cos(a),y+ry*pleat*sin(a),z
    w.surface(part,mat,n,m,point)

def hem(u,v):
    a=T*u
    # Short front and longer split coat tails behind the knees.
    lift=.038*max(0,-sin(a))+.024*max(0,cos(2*a))**6
    z=.19+.18*v+lift*(1-v)
    ripple=1+.11*cos(11*a+.7*v)*(1-v)
    return (.009-.016*v+(.121-.055*v)*ripple*cos(a),
            .004+(.069-.023*v)*ripple*sin(a),z)

def clothes():
    w.surface('Split coat',fabric,80,30,hem)
    w.tube('Hem binding',cord,[hem(i/96,0) for i in range(97)],.0018)
    rings('Jacket',fabric,[(-.008,.003,.35,.066,.045),(-.009,0,.422,.06,.044),
          (-.015,0,.496,.084,.05),(-.011,.001,.533,.064,.037),(-.008,0,.551,.028,.028)],n=56,folds=7,strength=.04)
    for side in (-1,1):
        end=.44 if side<0 else .386
        def collar(u,v):
            return (-.011+side*(.034-.092*v)+.02*(u-.5),-.03-.025*sin(pi*v)-.008*v,.548+(end-.548)*v)
        w.surface('Washed collar',cord,6,20,collar)
        w.tube('Edge stitch',dark,[collar(0,i/24) for i in range(25)],.0014)
    rings('Sash',fabric,[(-.008,.002,.353,.068,.046),(-.007,.002,.37,.069,.048),(-.008,.002,.381,.066,.046)],m=5)
    w.box('Buckle',metal,(-.01,-.047,.37),(.029,.008,.018),.002)
    for side in (-1,1):
        x=side*.057
        y=.028*side
        rings('Leg wraps',dark,[(x,y,.031,.022,.024),(x,y,.103,.022,.021),
              (x*.87,y-.014,.181,.033,.032),(x*.77,0,.29,.042,.043)],folds=7,strength=.09)
        w.ell('Straw sandals',wood,(x,y-.021,.021),(.031,.056,.017))
        for offset in (-.012,.008):
            w.path('Sandal straps',cord,lambda t:(x+.028*cos(pi*t),y-.024+offset+.004*sin(pi*t),.023+.013*sin(pi*t)),.0025,18,6)
        for j in range(4):
            z=.05+j*.014
            w.path('Gaiter laces',cord,lambda t:(x+.024*cos(T*t),y+.022*sin(T*t),z+.01*t),.0019,24,6)
        # Bent elbows angle back towards the hip and the wooden sword grip.
        w.ell('Shoulder seam',fabric,(-.012+side*.065,0,.493),(.037,.031,.035),24)
        def sleeve(u,v):
            v=1-v
            a=T*u
            mid=.025*sin(pi*v)
            return (-.012+side*(.062+.063*v+mid)+(.03-.009*v)*cos(a),
                    .004-.049*v+.016*sin(pi*v)+(.032-.01*v)*sin(a),
                    .501-.132*v+.015*cos(a)-.01*v*sin(a))
        w.surface('Work sleeves',fabric,36,18,sleeve)
        w.tube('Bound cuff',dark,[sleeve(i/40,0) for i in range(41)],.003)
        hx=-.012+side*.125
        w.ell('Hands',skin,(hx,-.052,.357),(.016,.018,.022))
        for j in range(4):
            w.ell('Hands',skin,(hx+.006*(j-1.5),-.064,.348+.002*abs(j-1.5)),(.0037,.008,.009),12)

def face():
    rings('Neck',skin,[(-.009,0,.528,.022,.023),(-.012,-.001,.579,.02,.022)],m=5)
    rings('Face',skin,[(-.012,-.01,.558,.012,.014),(-.011,-.006,.57,.026,.028),(-.012,-.002,.594,.035,.034),
          (-.012,0,.616,.04,.038),(-.012,.002,.638,.037,.036),(-.012,.004,.654,.024,.028)],n=52,m=24)
    for s in (-1,1):
        x=-.012+s*.016
        w.tube('Brows',ink,[(x-s*.01,-.035,.613),(x,-.038,.616),(x+s*.011,-.032,.617)],.002)
        w.tube('Eyes',ink,[(x-s*.008,-.035,.606),(x,-.037,.607),(x+s*.008,-.033,.609)],.0013)
        w.ell('Ears',skin,(-.012+s*.036,.001,.598),(.006,.008,.012),16)
    w.ell('Nose',skin,(-.012,-.034,.596),(.007,.01,.014))
    w.tube('Mouth',wood,[(-.022,-.032,.578),(-.013,-.034,.577),(-.004,-.031,.578)],.0013)
    w.ell('Hair',ink,(-.012,.015,.625),(.04,.034,.041))
    rings('Ponytail',ink,[(-.037,.061,.491,.009,.008),(-.028,.056,.53,.017,.015),(-.014,.046,.591,.021,.02),
          (-.012,.036,.625,.019,.02)],folds=6,strength=.15)

def canopy(u,v):
    a=T*u;r=.145*(1-v)+.004*v
    z=.632+.072*v+.021*v*v+.018*cos(a+1.25)*(1-v)+.004*cos(3*a)*(1-v)**3
    return -.012+r*cos(a),.005+.94*r*sin(a),z

def hat():
    w.surface('Woven hat',straw,96,26,canopy)
    for v in [0,.06,.19,.35,.52,.71,.87]:
        w.tube('Plaited brim',wood if v==0 else cord,[canopy(i/80,v) for i in range(81)],.002 if v==0 else .001,6)
    for i in range(32):
        w.tube('Radial weave',cord,[canopy(i/32+.022*sin(pi*t/16),t/16) for t in range(17)],.00085,5)
    w.tube('Hat cord',wood,[(-.061,-.01,.638),(-.046,-.024,.596),(-.021,-.034,.559),(.001,-.032,.556),
                           (.029,-.018,.598),(.044,.003,.643)],.0017)
    w.ell('Hat button',metal,(-.012,.005,.724),(.008,.008,.005),16)

def equipment():
    # Diamond-section wooden blade, worn point downward. Grip, guard and pommel share its axis.
    top=Vector((.113,-.054,.36));axis=Vector((.38,.02,-.925)).normalized()
    across=Vector((-axis.z,0,axis.x))
    def blade(u,v):
        corner=round(u*4)%4;pt=top+axis*(.037+.24*v)
        width=.011*(1-.32*v)*min(1,(1-v)*10)
        return pt+across*(width*cos(corner*pi/2))+Vector((0,.004*sin(corner*pi/2)*(1-v),0))
    w.surface('Practice sword',wood,4,18,blade,False)
    w.tube('Wrapped grip',dark,[top-axis*.046,top+axis*.036],.006,12)
    w.tube('Wood guard',wood,[top+axis*.034-across*.024,top+axis*.034+across*.024],.0055)
    w.ell('Pommel',metal,top-axis*.046,(.008,.008,.008),12)
    for s,x,y,z in [('Bottle',-.087,.018,.302),('Herb satchel',.08,.024,.327)]:
        if s=='Bottle':
            rings(s,wood,[(x,y,z-.044,.007,.007),(x,y,z-.028,.024,.022),(x,y,z-.013,.025,.024),
                  (x,y,z+.002,.01,.011),(x,y,z+.018,.018,.017),(x,y,z+.033,.006,.006),
                  (x,y,z+.042,.006,.006)],n=28,m=20)
        else:
            w.ell(s,dark,(x,y,z),(.028,.021,.034))
            w.ell('Flap',cord,(x,y-.01,z+.015),(.028,.013,.013))
        w.tube('Hanging cord',cord,[(x*.73,y,.374),(x,y,z+.038)],.002)
    w.box('Talisman bag',fabric,(-.053,-.039,.329),(.024,.013,.039),.004)
    w.box('Pouch tie',cord,(-.053,-.047,.34),(.024,.003,.004),.001)

def build():
    w.texture(w.material(fabric,(.69,.65,.53),.83),512,True)
    for name,color,rough in [(straw,(.38,.255,.111),.85),(dark,(.088,.109,.111),.81),(wood,(.245,.111,.043),.59),
        (skin,(.59,.343,.225),.62),(cord,(.48,.40,.27),.81),(ink,(.029,.024,.019),.48)]:
        w.material(name,color,rough)
    w.material(metal,(.64,.61,.55),.44,.6)
    clothes();face();hat();equipment();w.finish()
