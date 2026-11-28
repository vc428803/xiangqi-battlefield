"""Formation scholar. Dimensions in metres, facing Blender -Y."""
from math import cos, sin, pi, sqrt
import numpy as np
import workshop as w

TAU=2*pi
jade='Verdigris'
gold='EtchedBrass'
silk='ScholarSilk'
ink='Lacquer'
skin='Ochre'
paper='Vellum'
gem='SealLight'

def profile(part,mat,rings,pleats=0,amount=0,n=64,steps=32):
    def point(u,v):
        a=u*TAU
        z,x,y,rx,ry=[np.interp(v,np.linspace(0,1,len(rings)),col) for col in zip(*rings)]
        fold=1+amount*cos(pleats*a+1.5*v)*(1-.6*v)
        return x+rx*fold*cos(a),y+ry*fold*sin(a),z
    w.surface(part,mat,n,steps,point)

def braid(part,mat,points,r=.0015):
    w.tube(part,mat,points,r,8)

def robes():
    profile('Travelling robe',silk,[(.015,-.017,.019,.14,.096),(.09,-.012,.014,.126,.083),
        (.24,-.008,.008,.091,.066),(.36,.006,.004,.06,.045),(.46,.011,.001,.069,.048),
        (.525,.014,.003,.085,.046),(.555,.01,.003,.037,.035)],13,.13)
    # Split shoulder cape opens towards the viewer; scalloped lower edge follows gravity.
    def cloak(u,v):
        a=-1.05+u*5.13
        return (.012+(.107-.07*v)*cos(a),(.074-.041*v)*sin(a),
                .36+.19*v+.027*cos(3*a)*(1-v))
    w.surface('Scholar mantle',jade,64,20,cloak)
    braid('Mantle piping',gold,[cloak(i/80,0) for i in range(81)])
    for s in (-1,1):
        def lapel(u,v):
            return (.012+s*(.041-.071*v)+(.018+.003*v)*(u-.5),
                    -.036-.013*sin(pi*v)-.008*v-(.005 if s==1 else 0),.55-.145*v)
        w.surface('Cross collar',paper,8,24,lapel)
        braid('Collar binding',gold,[lapel(0,i/24) for i in range(25)],.0012)
        def panel(u,v):
            return (s*(.035+.035*v+.021*(u-.5)), -.043-.048*v+.006*sin(TAU*u+2*v),
                    .386-.345*v+.012*v*cos(pi*u))
        w.surface('Split stole',jade,12,28,panel)
        braid('Stole border',gold,[panel(0,i/32) for i in range(33)])
    profile('Woven girdle',ink,[(.37,.006,0,.065,.049),(.397,.009,0,.065,.049)],n=48,steps=3)
    w.ell('Jade clasp',jade,(.008,-.051,.385),(.018,.005,.013))
    for s in (-1,1):
        w.ell('Shoes',ink,(s*.041,-.026,.025),(.031,.055,.021))
    w.ell('Charm purse',silk,(-.074,-.026,.337),(.023,.016,.031))
    braid('Jade cord',gold,[(.053,-.035,.389),(.077,-.04,.345),(.07,-.045,.318)])
    w.oval('Waist pendant',jade,.07,-.045,.305,.009,.015,.003)

def sleeves():
    for s in (-1,1):
        # Right arm cradles the instrument; left hand rests by the sash.
        hand=(.147,-.094,.433) if s==1 else (-.087,-.073,.358)
        def cuff(u,v):
            a=u*TAU
            x=.011+s*.066+(hand[0]-.011-s*.066)*v+s*.026*sin(pi*v)
            y=-.004+(hand[1]+.004)*v
            z=.514+(hand[2]-.514)*v-.04*sin(pi*v)
            radius=.027+.022*v
            return (x+radius*cos(a),y+.55*radius*sin(a),z+radius*sin(a)-.055*v*v*(1-sin(a)))
        w.surface('Hanging sleeves',silk,48,26,cuff)
        braid('Cuff binding',gold,[cuff(i/48,1) for i in range(49)],.002)
        x,y,z=hand
        w.ell('Hands',skin,(x,y-.011,z+.008),(.015,.021,.008))
        for i in range(4):
            px=x+(i-1.5)*.006
            braid('Hands',skin,[(px,y-.019,z+.01),(px,y-.035,z+.012),(px+s*.003,y-.042+abs(i-1.5)*.003,z+.017)],.003)
        braid('Hands',skin,[(x-s*.012,y-.013,z+.009),(x-s*.021,y-.024,z+.017)],.004)

def portrait():
    profile('Neck',skin,[(.539,.011,0,.021,.02),(.584,.012,0,.019,.021)],n=32,steps=6)
    profile('Face',skin,[(.565,.012,-.008,.009,.015),(.577,.012,-.005,.024,.028),
        (.598,.012,0,.036,.032),(.625,.012,.002,.039,.037),(.65,.012,.004,.036,.035),
        (.668,.012,.006,.018,.023)],n=64,steps=28)
    for s in (-1,1):
        x=.012+s*.016
        braid('Brows',ink,[(x-s*.011,-.033,.629),(x,-.035,.632),(x+s*.011,-.028,.633)],.0019)
        braid('Eyes',ink,[(x-s*.009,-.032,.621),(x,-.034,.622),(x+s*.009,-.03,.624)],.00135)
        w.ell('Ears',skin,(.012+s*.036,.003,.61),(.006,.009,.012))
    w.ell('Nose',skin,(.012,-.033,.613),(.006,.009,.014))
    braid('Mouth','Rosewood',[(.003,-.031,.593),(.012,-.033,.592),(.021,-.03,.594)],.0015)
    # Sculpted widow's peak and a long asymmetric sweep behind the left shoulder.
    def cap(u,v):
        a=TAU*u
        b=(.02+.41*(-sin(a))+.11*cos(2*a+.5))*(1-v)+pi*.5*v
        return (.012+.044*cos(b)*cos(a),.002+.045*cos(b)*sin(a),.619+.057*sin(b))
    w.surface('Hair cap',ink,64,20,cap)
    for s in (-1,1):
        for j in range(4):
            braid('Temple locks',ink,[(.012+s*(.017+j*.003),-.029,.657),(.012+s*(.032+j*.002),-.025,.634),(.012+s*(.036+j*.0015),-.017,.607),(.012+s*.036,-.014,.591+j*.003)],.0021)
    profile('Side braid',ink,[(.365,-.05,.058,.011,.009),(.435,-.055,.051,.023,.016),
        (.513,-.043,.041,.028,.019),(.575,-.021,.03,.025,.024),(.645,.008,.029,.029,.021)],7,.16)
    w.ell('Topknot',ink,(.01,.019,.673),(.027,.024,.032))
    for s in (-1,1):
        braid('Kingfisher crown',gold,[(.011+s*.023,.001,.659),(.011+s*.032,.004,.679),
            (.011+s*.018,.014,.696),(.011+s*.008,.017,.709)],.0024)
    w.oval('Crown seal',gold,.012,-.003,.678,.011,.014,.002)
    w.ell('Crown seal',jade,(.012,-.004,.678),(.008,.004,.01))

DISC=(.143,-.109,.486)
def disc(x,y,h):
    return DISC[0]+x,DISC[1]+.71*y-.70*h,DISC[2]+.70*y+.71*h

def instruments():
    part='DivinationWheel'
    def ring(mat,r,t,h):
        w.surface(part,mat,80,8,lambda u,v:disc((r+t*cos(TAU*v))*cos(TAU*u),(r+t*cos(TAU*v))*sin(TAU*u),h+t*sin(TAU*v)))
    w.surface(part,jade,80,6,lambda u,v:disc(.077*(1-v)*cos(TAU*u),.077*(1-v)*sin(TAU*u),.002*v))
    for r,t,h in [(.077,.003,0),(.065,.0016,.002),(.035,.002,.003),(.019,.0018,.005)]:
        ring(gold,r,t,h)
    for i in range(8):
        a=i*pi/4
        for j in range(3):
            r=.042+j*.007
            for start,end in ([(-.013,-.003),(.003,.013)] if i&(1<<j) else [(-.013,.013)]):
                braid(part,paper,[disc(r*cos(a)-k*sin(a),r*sin(a)+k*cos(a),.004) for k in (start,end)],.0016)
        braid(part,gold,[disc(r*cos(a+.38),r*sin(a+.38),.005) for r in (.036,.063)],.0009)
    w.surface(part,gem,10,4,lambda u,v:disc(.015*sin(pi*v)*cos(TAU*u),.015*sin(pi*v)*sin(TAU*u),.005+.023*v),False)
    for i,(x,y,z) in enumerate([(-.152,-.019,.438),(-.128,.014,.512),(.19,-.024,.546)]):
        def slip(u,v):
            return (x+(u-.5)*.024+.008*sin(pi*v),y+.012*sin(2*v+i)+.005*u,z+.05*v)
        w.surface('PaperSeals',paper,4,12,slip)
        for j in range(3):
            braid('PaperSeals',gold,[slip(.2,.2+j*.22),slip(.8,.31+j*.22),slip(.34,.35+j*.22)],.0012)

def build():
    w.material(jade,(.045,.175,.161),.5,.19)
    w.material(gold,(.56,.364,.147),.38,.68)
    w.texture(w.material(silk,(.77,.74,.66),.63),512,True)
    w.material(ink,(.021,.029,.035),.37)
    w.material(skin,(.64,.391,.27),.57)
    w.material(paper,(.74,.67,.48),.68)
    w.material(gem,(.10,.49,.45),.27,.17,.55)
    w.material('Rosewood',(.26,.108,.082))
    robes();sleeves();portrait();instruments();w.finish()
