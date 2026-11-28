"""Wind rider: staggered surf stance, swept hair and a jade swallow-tail sword."""
from math import sin, cos, pi
from mathutils import Vector
import workshop as w
from wanderer import rings

T = 2*pi
pigments = ['Ink','Skin','Jade','CloudSteel','Brass','Lip']
anchors = {'SpiritAnchor':(-.29,.028,.095),'TrailAnchor':(-.36,.03,.091),'ImpactAnchor':(.35,-.03,.115)}

def line(group,material,points,radius):
    w.tube(group,material,points,radius,10)

def clothing():
    # Raised leading knee and a planted rear foot, centred on the blade ridge.
    for s in [-1,1]:
        x=.10*s
        rings('Boots','Ink',[(x,-.018*s,.108,.033,.021),(x+.007,-.018*s,.121,.035,.022),
              (x-.005,-.016*s,.151,.019,.018),(x+.018*s,-.015*s,.217,.023,.022),
              (.015*s,.008,.297,.033,.029)],36,22)
        rings('Breeches','WindSash',[(x-.002,-.016*s,.16,.022,.02),(x+.019*s,-.014*s,.214,.032,.025),
              (x*.65,-.002,.253,.034,.028),(.026*s,.005,.313,.038,.033)],32,18,6,.045)
    def coat(u,v):
        a=T*u; drift=(1-v)**1.48
        pleat=1+.115*cos(9*a+.6*sin(a)+1.5*v)*drift
        return (.015-.088*drift+(.056+.079*drift)*pleat*cos(a),
                .01+.034*drift+(.043+.036*drift)*pleat*sin(a),
                .193+.204*v+.063*drift*cos(a-.7))
    w.surface('FlyingHem','WindSilk',104,42,coat)
    rings('Torso','WindSilk',[(.016,.009,.367,.058,.043),(.02,.003,.416,.05,.037),
          (.029,-.007,.49,.061,.041),(.042,-.012,.541,.068,.038),(.046,-.015,.562,.027,.025)],64,36,7,.035)
    for s in [-1,1]:
        def collar(u,v):
            return (.042+s*(.026-.067*v)+.014*(u-.5)-.014*v,
                    -.037-.022*sin(pi*v)-.008*v-(.003 if s>0 else 0),.562-(.13 if s>0 else .082)*v)
        w.surface('Lapel','WindSash',8,20,collar)
        line('Stitch','Brass',[collar(0,i/18) for i in range(19)],.0013)
    rings('Belt','WindSash',[(.018,.008,.374,.058,.046),(.018,.007,.386,.059,.046),(.019,.006,.397,.057,.043)],40,8)
    for s in [-1,1]:
        w.surface('Silk streamers','WindSash',12,42,lambda u,v:(-.021-.154*v+.014*(u-.5),.026+s*.016+.043*v+.016*sin(v*T+s),.386-.086*v+.026*sin(v*T+.6*u)))
    w.oval('Charm','Jade',.059,-.048,.337,.011,.017,.004)
    line('Charm cord','Brass',[(.05,-.031,.387),(.061,-.046,.358),(.059,-.048,.355)],.002)

def arms():
    for s in [-1,1]:
        shoulder=Vector((.034+s*.053,-.009,.524))
        elbow=Vector((-.094,.022,.475) if s<0 else (.127,-.039,.463))
        wrist=Vector((-.166,.045,.50) if s<0 else (.161,-.108,.486))
        def sleeve(u,v):
            a=T*u;t=1-v
            centre=shoulder*(1-t)**2+elbow*2*t*(1-t)+wrist*t*t
            axis=((elbow-shoulder)*(1-t)+(wrist-elbow)*t).normalized()
            n=axis.cross(Vector((0,0,1))).normalized()
            b=axis.cross(n);r=.026+.009*sin(t*pi)+.004*t
            return centre+n*r*cos(a)+b*r*sin(a)-Vector((.013*t*t,0,.012*t*t*(1-cos(a))))
        w.ell('Shoulders','WindSilk',shoulder,(.031,.03,.031),24)
        w.surface('Sleeves','WindSilk',44,28,sleeve)
        line('Wrist band','WindSash',[sleeve(i/40,0) for i in range(41)],.0025)
        end=wrist+Vector((.009*s,-.004,0))
        w.ell('Palm','Skin',end,(.014,.01,.008))
        for j in range(4):
            p=end+Vector((.007*s,.005*(j-1.5),0))
            line('Fingers','Skin',[p,p+Vector((.012*s,-.002,.002)),p+Vector((.018*s,-.002,-.002))],.0022)

def head():
    rings('Neck','Skin',[(.046,-.016,.546,.019,.019),(.052,-.018,.586,.019,.019)])
    rings('Face','Skin',[(.055,-.028,.57,.008,.011),(.055,-.024,.581,.02,.021),
          (.056,-.019,.60,.029,.028),(.055,-.018,.625,.033,.032),(.055,-.016,.649,.027,.028),(.055,-.014,.663,.012,.018)],56,30)
    for s in [-1,1]:
        x=.055+s*.014
        for z,r in [(.613,.0013),(.622,.002)]:
            line('Eyes','Ink',[(x-.007,-.047,z),(x,-.049,z+.002),(x+.007,-.046,z+.003)],r)
    w.ell('Nose','Skin',(.056,-.049,.608),(.005,.006,.012))
    line('Mouth','Lip',[(.048,-.044,.59),(.055,-.046,.589),(.063,-.044,.591)],.0014)
    def cap(u,v):
        a=T*u;b=(.03-.56*sin(a)+.09*cos(3*a))*(1-v)+pi/2*v
        return .055+.036*cos(b)*cos(a),-.016+.036*cos(b)*sin(a),.622+.049*sin(b)
    w.surface('Haircap','Ink',56,26,cap)
    w.ell('Topknot','Ink',(.043,.006,.666),(.025,.026,.021))
    line('Hairpin','Jade',[(.017,-.002,.67),(.069,.021,.68)],.003)
    for i in range(6):
        a=.003*i
        rings('WindLocks','Ink',[(-.19+a,.066,.493+a,.002,.0015),(-.147+a,.073,.52+a,.009,.005),
              (-.096+a,.046,.565+a,.011,.006),(-.041+a,.039,.604+a,.012,.008),(.034+a,.015,.657,.008,.008)],30,26)

def blade():
    def face(u,v):
        angle=round(4*u)*pi/2
        breadth=(.034+.014*sin(v*pi))*(min(1,(1-v)*5))
        return -.235+.596*v,.023-.056*v+breadth*cos(angle),.095+.014*v+.009*sin(angle)*(1-v*.5)
    w.surface('CloudSword','CloudSteel',4,36,face,False)
    for s in [-1,1]:
        pts=[(-.24,.024,.096),(-.256,.024+s*.033,.105),(-.27,.024+s*.044,.116)]
        line('CloudSword','Brass',pts,.005)
        w.path('CloudSword','Jade',lambda t:(-.21+.44*t,.024-.046*t+s*.011*sin(t*pi*4),.104+.01*t),.0015)
    line('CloudSword','Ink',[(-.353,.035,.092),(-.237,.024,.095)],.009)
    w.ell('CloudSword','Jade',(-.36,.035,.092),(.013,.014,.012))
    for i in range(7):
        x=-.34+i*.013
        line('CloudSword','Brass',[(x,.027,.091),(x+.005,.029,.10),(x+.009,.039,.096)],.002)

def build():
    w.texture(w.material('WindSilk',(.82,.82,.77),.67),512,True)
    w.material('WindSash',(.48,.22,.19),.56)
    for n,col,r,m in [('Ink',(.025,.03,.045),.45,0),('Skin',(.72,.47,.36),.62,0),
        ('Jade',(.37,.78,.72),.31,.23),('CloudSteel',(.46,.73,.75),.29,.6),
        ('Brass',(.69,.53,.31),.35,.65),('Lip',(.37,.14,.12),.5,0)]:
        w.material(n,col,r,m)
    clothing();arms();head();blade();w.finish()
