from studio import *
from anatomy import arm,shoulder,elbow,wrist
import numpy as np
def tailoring():
    # Horizontal fitting lines from hem through supported waist, chest, shoulder and neckline.
    levels=[.02,.16,.45,.72,.92,1.06,1.15,1.27,1.39,1.45,1.492,1.545]
    widths=[.387,.341,.286,.237,.202,.173,.169,.187,.207,.219,.185,.073]
    depths=[.291,.258,.216,.177,.159,.146,.14,.149,.148,.133,.108,.081]
    offsets=[.012,.01,0,-.01,-.014,-.024,-.026,-.025,-.012,0,.003,-.014]
    def dress(u,v,outer=False):
        z=.022+1.521*v
        opening=.52+.23*sin(v*4.1) if outer else 0
        a=-pi/2+opening+(T-2*opening)*u
        hem=(1-min(1,v/.70))**1.65
        folds=hem*(.022*cos(13*a+1.8*v)+.009*cos(21*a-2*v)+.006*sin(7*a+v))
        folds+=.004*sin(12*a+v*5)*sin(pi*v)**2
        ease=.017 if outer else 0
        rx=np.interp(z,levels,widths)+folds+ease
        ry=np.interp(z,levels,depths)+folds+ease
        return Vector((rx*cos(a)-hem*.025,ry*sin(a)+np.interp(z,levels,offsets)+hem*.035,z+hem*(.012*cos(7*a)+(.012 if outer else 0))))
    for outer,mat in [(False,'Ivory'),(True,'Garnet')]:
        fn=lambda u,v:dress(u,v,outer)
        grid('Crane court outer mantle' if outer else 'Pearl silk long robe',mat,170,86,fn,.003)
        for v in [.008,.018,.054]:
            paths('Woven border','Thread',[curve(lambda t:fn(t,v),220)],.0016)
        stems=[]
        for j in range(54 if not outer else 42):
            n=54 if not outer else 42;u=(j+.5)/n
            for side in [-1,1]:
                stems.append(curve(lambda t:fn(u+side*.004*sin(pi*t)**1.1,.021+.029*t),19))
                stems.append(curve(lambda t:fn(u+side*.006*t,.028+.011*sin(pi*t)),14))
        paths('Embroidered lotus chain','Thread',stems,.0011)
        for side in [-1,1]:
            def stitch(h,v):
                u=(.045+side*h if side==1 else .955+side*h) if outer else (side*(.025+h))%1
                p=fn(u,v)
                return p+Vector((p.x,p.y,0)).normalized()*.0016
            def branch(v):
                return .007*sin(v*28)+.005*sin(v*49)
            embroidery=[curve(lambda t:stitch(branch(.08+.32*t),.08+.32*t),100)]
            for k in range(18):
                v=.08+.017*k
                d=1 if k%2 else -1
                embroidery.append(curve(lambda t:stitch(branch(v)+d*.008*sin(pi*t)+d*.012*t,v+.020*t),25))
                embroidery.append(curve(lambda t:stitch(branch(v)+d*.012*t,v+.020*t),25))
            paths('Climbing laurel embroidery','Thread',embroidery,.0015)
        if outer:
            for u in [.002,.010,.988,.998]:
                paths('Mantle piping','Gold',[curve(lambda t:fn(u,t),150)],.0018)
            for side in [0,1]:
                sprigs=[]
                for j in range(25):
                    v=.061+j*.034
                    sprigs.append(curve(lambda t:fn((.015+.006*sin(pi*t)) if not side else (.985-.006*sin(pi*t)),v+.021*t),18))
                paths('Cloud braid','Thread',sprigs,.00135)
    # Overlapping lapels follow the front plane of the fitted bodice.
    for s in [-1,1]:
        def lapel(u,v):
            z=1.542-(.44 if s<0 else .40)*v
            x=s*(.061-.139*v)+.038*(u-.5)
            rx=np.interp(z,levels,widths);ry=np.interp(z,levels,depths)
            y=np.interp(z,levels,offsets)-ry*max(.05,1-(x/rx)**2)**.5-.023-(.006 if s<0 else 0)
            return (x,y,z)
        grid('Folded silk lapel','Ivory',10,60,lapel,.003)
        for u in [.05,.16,.92]:paths('Lapel couched gold','Thread',[curve(lambda t:lapel(u,t))],.0013)
    def belt(u,v):
        a=T*u;z=1.055+.097*v+.011*cos(2*a)
        return (.189*cos(a),-.026+.173*sin(a),z)
    grid('Leather girdle','Leather',110,14,belt,.005)
    for v in [.04,.14,.85,.96]:paths('Girdle edge','Gold',[curve(lambda t:belt(t,v),150)],.0023)
    for j in range(16):
        u=(j+.5)/16;x,y,z=belt(u,.5)
        bead('Girdle bosses','Gold',(x,y,z),(.013,.011,.014))
    bead('Seal bezel','Gold',(0,-.205,1.101),(.045,.012,.035))
    bead('River jade seal','Jade',(0,-.215,1.101),(.033,.009,.024))
    for s in [-1,1]:
        pts=[(.047*s,-.201,1.081),(.071*s,-.212,1.012),(.06*s,-.209,.963)]
        paths('Knotted silk cord','Plum',[pts],.0034)
        ob=bead('Carved tally','Jade' if s<0 else 'Bronze',pts[-1],(.015,.006,.029))
        paths('Pendant tassels','Garnet',[curve(lambda t:(.06*s+.0018*k+.004*t,-.209+.004*t,.941-.062*t+.002*sin(k)),14) for k in range(-4,5)],.0012)

def sleeves():
    for s in [-1,1]:
        start=shoulder(s);e=elbow(s);end=wrist(s)+Vector((s*.003,-.006,-.021))
        def tube(u,v,outer):
            t=v if not outer else v*.855
            joint=arm(s,e); cuff=arm(s,end)
            p=start*(1-t)**2+joint*2*t*(1-t)+cuff*t*t
            tangent=((joint-start)*(1-t)+(cuff-joint)*t).normalized()
            n=tangent.cross(Vector((0,0,1))).normalized()
            up=tangent.cross(n)
            if up.z<0:up=-up
            a=T*u
            width=.079-.022*sin(pi*t)+.018*t
            hang=.055+.040*t+.160*t*t
            if outer:width+=.019;hang+=.032
            flute=.006*sin(a*9+2*t)*sin(t*pi*.8)
            return p+n*(width+flute)*cos(a)+up*(hang+flute)*sin(a)-Vector((0,0,(hang-.07)*.94))
        for outer,mat in [(False,'Ivory'),(True,'Garnet')]:
            fn=lambda u,v:tube(u,v,outer)
            grid('Hanging ceremonial oversleeve' if outer else 'Gathered wrist sleeve',mat,88,54,fn,.0028)
            for v in [.924,.944,.986,.999]:
                paths('Sleeve woven guard','Thread',[curve(lambda u:fn(u,v),110)],.0015)
            for j in range(24):
                paths('Cuff sprig','Thread',[curve(lambda t:fn((j+.5+.32*sin(pi*t))/24,.947+.035*t),18)],.0011)
        # A cut brocade shoulder piece drapes from collar to upper sleeve.
        def yoke(u,v):
            a=-1.18+2.55*u
            drape=cos(a)
            reach=.079+.242*v
            x=s*reach*cos(a)
            y=(.091+.132*v)*sin(a)-.008
            z=1.545-.040*v-.068*v*v-.048*abs(sin(a))*v
            if s>0:z-=.068*v*v*drape
            return (x,y,z+.005*sin(6*a)*v*v)
        grid('Cut shoulder brocade','Plum',72,32,yoke,.002)
        for v in [.83,.94,.99]:
            paths('Shoulder binding','Thread',[curve(lambda t:yoke(t,v),90)],.0011)
        # Low leather court shoes cover the feet below the hanging silks.
        bead('Court shoe','Leather',(s*.134,-.062,.043),(.071,.149,.043))
        bead('Stitched sole','Bronze',(s*.134,-.062,.012),(.073,.149,.012))
