"""Restyle the saved, editable C.2 mesh in its original Blender coordinates."""
import math
import bpy
from mathutils import Vector
import workshop as w

def refine():
    # Rotate the forearms toward the viewer about changing elbow pivots.
    def gesture(x,y,z,side):
        reach=max(0,min(1,(abs(x)-.070)/.144))
        angle=(.86 if side<0 else .46)*reach
        arm=abs(x)-.07
        return (side*(.07+arm*math.cos(angle)),y-arm*math.sin(angle),
                z+(.057 if side<0 else -.060)*reach**1.5-.017*math.sin(reach*math.pi))

    for obj in list(bpy.context.scene.objects):
        name=obj.name
        for vertex in obj.data.vertices:
            x,y,z=vertex.co
            if name in ('Left sleeve','Right sleeve','Cuff embroidery'):
                x,y,z=gesture(x,y,z,1 if x>0 else -1)
            elif name in ('Brocade mantle','Inner gown','Mantle edging','Embroidered lapels'):
                skirt=max(0,1-z/.42)
                twist=.19*skirt**1.4
                x,y=x*math.cos(twist)-y*math.sin(twist),x*math.sin(twist)+y*math.cos(twist)
                x+=.017*skirt**2; y+=.008*skirt*math.sin(9*z)
                z+=.014*skirt**2*math.sin(3*math.atan2(y,x)+.7)
            elif name in ('Face','Eyes','Brows and eyes','Crown','Combed hair','Long hair','Neck'):
                x*=.95
                y-=.011*(1-max(0,min(1,(z-.60)/.10)))
                if name=='Long hair' and z<.64:
                    x+=.02*math.sin((.64-z)*12);y+=(.64-z)*.20
            vertex.co=(x,y,z)
    # Individual tapered phalanges, thumb and two distinct wrist gestures.
    bpy.data.objects.remove(bpy.data.objects['Hands'],do_unlink=True)
    w.parts.clear();w.MATS.update({m.name:m for m in bpy.data.materials})
    for s in (-1,1):
        def hand(x,y,z):
            px,py,pz=gesture(s*.213,-.092,.52+(.056 if s<0 else -.018),s)
            return (px+s*x*.74,py+y-x*.55,pz+z)
        w.ell('Hands','WarmSkin',hand(.005,0,0),(.018,.023,.011),18)
        for j,length in enumerate([.026,.033,.030,.023]):
            offset=(j-1.5)*.008
            w.path('Hands','WarmSkin',lambda t,L=length,d=offset:hand(.009+L*t,d*(1+.25*t),.004-.009*t*t+.003*math.sin(t*math.pi)),
                   lambda t:.0045*(1-.66*t),8,8)
        w.path('Hands','WarmSkin',lambda t:hand(.007+.009*t,-.012-.015*t,.001+.005*math.sin(t*math.pi)),lambda t:.005*(1-.65*t),9)
        # Crown temples and pendant strands frame the cheek instead of widening the head.
        w.path('Temple filigree','AntiqueGold',lambda t:(s*(.013+.034*t),-.024+.028*t,.748+.027*math.sin(t*math.pi)-.036*t),.0018,22)
        w.path('Temple filigree','AntiqueGold',lambda t:(s*(.046+.002*math.sin(7*t)),.003,.713-.052*t),.0014,14)
        w.ell('Temple filigree','Celadon',(s*.047,.003,.659),(.0035,.0035,.005),12)
    for s in (-1,1):
        # A loose belt pendant breaks the straight hem and reads in silhouette.
        def ribbon(u,t):
            swing=math.sin(math.pi*t)
            return (s*(.063+.105*t+.048*math.sin(5*t))+(u-.5)*(.022+.014*swing),
                    -.05+.093*t-.051*swing+.008*(u-.5)*math.sin(6*t),
                    .43-.31*t+.055*math.sin(5*t))
        w.surface('Trailing silk','FactionSilk',3,30,ribbon)
        for edge in [0,1]:
            w.path('Trailing silk','AntiqueGold',lambda t:ribbon(edge,t),.0013,24,5)
    w.finish()
