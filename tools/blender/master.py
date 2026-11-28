"""The master in travelling court dress; lengths are in board intersections."""
from workshop import *
import workshop as w

def robe(part,mat,rings,folds,phase=0):
    def skin(u,v):
        f=v*(len(rings)-1);i=min(int(f),len(rings)-2);t=f-i
        x,y,z,rx,ry,flute=[a+(b-a)*t for a,b in zip(rings[i],rings[i+1])]
        a=(-pi/2+.67+(TAU-1.34)*u) if part=='Brocade mantle' else TAU*u
        pleat=1+flute*(.68*cos(folds*a+phase+.8*v)+.32*cos((folds-3)*a-2*v))
        return x+rx*cos(a)*pleat,y+ry*sin(a)*pleat,z+(.006 if part in ('Brocade mantle','Inner gown') else 0)*(1-v)**3*cos(folds*a)
    surface(part,mat,48*w.detail,(len(rings)-1)*2,skin)
    if part!='Face':path(part,'AntiqueGold',lambda t:skin(t,.012),.0025,48,6)
    return skin

def build():
    gold='AntiqueGold'; silk='FactionSilk'; ivory='MoonSilk'; hair='InkHair'; skin='WarmSkin'
    # Forward toe and trailing heel peek through the offset hem.
    for side in [-1,1]:
        ell('Boots',hair,(side*.071,-.026, .031),(.039,.073,.03),14)
    robe('Inner gown',ivory,[(0,0,.027,.161,.125,.11),(0,.003,.12,.131,.093,.10),(0,0,.30,.085,.063,.06),(0,0,.44,.064,.055,.03),(0,0,.528,.079,.059,.015),(0,0,.565,.084,.049,.008),(0,0,.594,.031,.032,0)],13)
    outer=robe('Brocade mantle',silk,[(.012,.038,.04,.187,.135,.12),(.005,.019,.11,.151,.103,.13),(0,0,.27,.105,.076,.10),(0,0,.427,.070,.056,.04),(0,0,.505,.086,.064,.02),(0,0,.568,.100,.055,.02),(0,0,.594,.038,.039,.01)],15)
    for edge in [0,1]:
        path('Mantle edging',gold,lambda t:outer(edge,t),.0026,32)
    for side in [-1,1]:
        lift=.056 if side<0 else -.018
        # Silk lapels overlap in front, opening to reveal the ivory undergown.
        def panel(u,v):
            x=(side*(.119*(1-v)**2+.026)+(.045*side)*(u-.5)*(1.38-v))
            y=-.132+.095*v+.013*(u-.5)**2-.004*sin(v*8)
            return (x,y,.038+.548*v)
        surface('Embroidered lapels',ivory,7,26,panel)
        for edge in [0,1]:path('Embroidered lapels',gold,lambda t:panel(edge,t),.0024,28)
        for j in range(7):
            path('Embroidered lapels',gold,lambda t,j=j:panel(.5+.33*sin(TAU*t),.08+j*.1+.019*cos(TAU*t)),.00125,16,5)
        # Hanging water sleeves: elliptical cuff opening with a lined interior.
        def sleeve(u,v):
            a=TAU*u
            cx=side*(.075+.137*v);cy=-.009-.075*v*v;cz=.548+(-.074+lift)*v+.018*sin(v*pi)
            r=(.035+.065*v*v)*(1+.078*cos(a*7+.6*v))
            return cx+side*.016*cos(a)*v,cy+r*.67*cos(a),cz+r*sin(a)-.044*v*v
        surface('Left sleeve' if side<0 else 'Right sleeve',silk,36*w.detail,15,sleeve)
        path('Cuff embroidery',gold,lambda t:sleeve(t,1),.004,48)
        path('Cuff embroidery',ivory,lambda t:sleeve(t,.92),.0045,48)
        wrist=(side*.213,-.092,.52+lift)
        ell('Hands',skin,wrist,(.030,.024,.015),16)
        for j in range(4):
            tube('Hands',skin,[(side*.217,-.106+j*.009,.52+lift),(side*(.249-.004*abs(j-1)),-.11+j*.009,.515+lift)],.004,7)
    for side in [-1,1]:
        def collar(u,v):
            return (side*(.039-.077*v)+(u-.5)*.018,-.052-.035*v-.005*sin(v*pi),.596-.15*v)
        surface('Crossed collar',ivory,4,18,collar)
        path('Crossed collar',gold,lambda t:collar(0,t),.0018,16)
    robe('Sash',gold,[(0,0,.412,.077,.064,0),(0,0,.421,.078,.065,0),(0,0,.439,.077,.064,0)],6)
    ell('Jade pendant','Celadon',(.049,-.084,.367),(.017,.008,.024))
    path('Jade pendant',gold,lambda t:(.047+.012*sin(t*pi),-.079-.004*t,.424-.046*t),.0025)
    box('Jade pendant',gold,(-.052,-.087,.358),(.025,.009,.043),.004)
    tube('Jade pendant',gold,[(-.045,-.072,.42),(-.052,-.087,.376)],.0025)
    ell('Neck',skin,(0,0,.60),(.027,.026,.049))
    # Narrow jaw, brow ridge, temples and bridge are modelled separately.
    robe('Face',skin,[(0,-.017,.604,.005,.007,0),(0,-.013,.609,.024,.025,0),(0,-.004,.62,.038,.040,0),(0,0,.649,.051,.048,0),(0,.002,.682,.053,.050,0),(0,.004,.702,.042,.040,0)],6)
    ell('Face',skin,(0,-.048,.65),(.007,.008,.015),16)
    for side in [-1,1]:
        ell('Face',skin,(side*.051,.001,.651),(.009,.01,.016),14)
        path('Brows and eyes',hair,lambda t:(side*(.009+.027*t),-.048+.009*t,.671+.003*sin(pi*t)),.0024,14)
        def eyelid(u,v):
            return (side*(.010+.026*u),-.0495+.009*u-.0018*sin(pi*u),.659+.002*u+(v-.5)*.007*sin(pi*u))
        surface('Eyes','MoonSilk',12,3,eyelid)
        path('Brows and eyes',hair,lambda t:eyelid(t,1),lambda t:.0007+.0007*sin(t*pi),14)
        ell('Eyes',hair,(side*.021,-.048,.660),(.0026,.0013,.0026),12)
        path('Long hair',hair,lambda t:(side*(.042+.022*t+.011*sin(5*t)),.008+.043*t,.682-.222*t),lambda t:.014*(1-.91*t),30)
    path('Face','Lips',lambda t:((t-.5)*.024,-.043-.003*sin(t*pi),.632+.0015*cos(t*TAU)),.002)
    ell('Long hair',hair,(0,.014,.69),(.055,.050,.041))
    ell('Long hair',hair,(0,.033,.594),(.046,.032,.096))
    for side in [-1,1]:
        for strand in range(5):
            path('Combed hair',hair,lambda t:(side*(.008+.008*strand+.029*t),-.035+.050*t*t,.714-.013*strand/5-.082*t*t),lambda t:.0028*(1-.78*t),18)
    ell('Crown',hair,(0,.012,.739),(.035,.034,.039))
    for j in range(7):
        x=(j-3)*.008
        path('Crown',gold,lambda t:(x*(1+.35*t),-.022+.032*t,.706+.062*sin(t*pi*.85)+.012*(1-abs(x)/.03)),.0028)
    ell('Crown','Celadon',(0,-.025,.73),(.008,.005,.012))
    oval('Solar nimbus',gold,0,.075,.652,.117,.117,.0035)
    oval('Solar nimbus',gold,0,.075,.652,.108,.108,.0013)
    for j in range(12):
        a=j*pi/6
        tube('Solar nimbus',gold,[(r*cos(a),.075,.652+r*sin(a)) for r in [.117,.125 if j%3 else .134]],.0018)
