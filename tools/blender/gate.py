"""Three-bay ceremonial gate with lifted hips, ruyi brackets and a moon opening."""
from workshop import *
import workshop as w

def build():
    stone='CloudStone';wood='VermilionWood';gold='AntiqueGold';tile='NightTile'
    for j in range(5):
        box('Stone terrace',stone,(0,0,.033+j*.052),(3.72-j*.11,1.13-j*.11,.068),.019)
    for x in [-1.62,-1.31,1.31,1.62]:
        for y in [-.36,.36]:
            box('Stone balustrade',stone,(x,y,.35),(.086,.086,.28))
            ell('Stone balustrade',stone,(x,y,.51),(.054,.054,.071),12)
    for s in [-1,1]:
        for y in [-.36,.36]:
            box('Stone balustrade',stone,(s*1.46,y,.388),(.29,.043,.062))
    for x in [-1.42,-.79,.79,1.42]:
        h=1.24 if abs(x)<1 else .91
        for y in [-.21,.21]:
            for j,r in enumerate([.124,.11,.089]):
                box('Column bases',stone,(x,y,.274+.051*j),(2*r,2*r,.057))
            tube('Stone pillars',stone,[(x,y,.39),(x,y,.46),(x,y,h)],lambda t:.087-.014*t,18*w.detail)
            for z in [.435,h-.12,h-.06]:
                tube('Pillar collars',gold,[(x,y,z),(x,y,z+.024)],.091,18)
            for j in range(3):
                spread=.085+j*.055;z=h+.054*j
                for direction in [-1,1]:
                    path('Interlocked brackets',wood,lambda t:(x+direction*spread*t,y,z+.046*t**2),.030,8)
                    path('Interlocked brackets',gold,lambda t:(x+direction*.04*t,y+direction*spread*t,z+.037*t**2),.016,8)
                box('Interlocked brackets',wood,(x,y,z+.037),(spread*2,.09,.047))
    for side in [-1,1]:
        x=side*1.105
        box('Pierced lattice',wood,(x,.06,.69),(.50,.075,.72))
        for j in range(7):
            for direction in [-1,1]:
                a=(j-3)*.084
                tube('Pierced lattice',gold,[(x+a*.68,-.003,.53),(x+a*.68+direction*.073,-.003,.66),(x+a*.68,-.003,.79)],.008)
    box('Carved lintel',wood,(0,0,1.37),(1.97,.53,.17))
    for j in range(15):
        x=(j-7)*.124
        path('Cloud scroll frieze',gold,lambda t:(x+.045*cos(t*TAU*1.3)*t,-.276,1.36+.039*sin(t*TAU*1.3)*t),.007,16)
    def roof(cx,z,span,depth,rise,tiles):
        for side in [-1,1]:
            def p(u,v):
                a=u*2-1
                return (cx+span*a*(1-.42*v),side*depth*(1-v),
                        z+rise*(.22*v+.78*v*v)+rise*.52*abs(a)**4*(1-v))
            surface('Glazed tile fields',tile,tiles,7*w.detail,p)
            for j in range(tiles+1):
                u=j/tiles
                path('Tile channels','TileLip',lambda t:p(u,t),.012 if span>1 else .009,6*w.detail,5)
                x,y,h=p(u,0)
                tube('Eave end caps',gold,[(x,y,h),(x,y+side*.022,h)],.014,8)
            for j in range(1,6):
                path('Tile courses',tile,lambda t:p(t,j/6),.008,16,5)
            path('Gilt fascia',gold,lambda t:p(t,0),.018,36)
            for u in [0,1]:
                path('Hip crests',gold,lambda t:p(u,t),.022,20)
                x,y,h=p(u,0)
                path('Flying finials',gold,lambda t:(x+(u*2-1)*.12*t,y+side*.06*t,h+.13*t*t),lambda t:.023*(1-.85*t),12)
        # Close gable ends with shaped tympana.
        for s in [-1,1]:
            surface('Gable screens',wood,12,12,lambda u,v:(cx+s*span*(1-.42*v),depth*(2*u-1)*(1-v),z+rise*(.22*v+.78*v*v)+rise*.52*(1-v)),False)
        tube('Main ridges',gold,[(cx-span*.60,0,z+rise),(cx+span*.60,0,z+rise)],.029,12)
    for side in [-1,1]:roof(side*1.15,1.02,.61,.40,.25,15*w.detail)
    roof(0,1.46,1.12,.46,.30,30*w.detail)
    box('Clerestory',wood,(0,0,1.755),(1.24,.39,.22))
    roof(0,1.87,.89,.39,.27,25*w.detail)
    for rad,mat,wire in [(.487,stone,.076),(.482,gold,.021),(.439,'SpiritGlass',.014)]:
        oval('Moon portal',mat,0,-.026,.807,rad,rad,wire)
    for j in range(16):
        a=j*TAU/16
        ell('Moon portal','Celadon',(.479*cos(a),-.095,.807+.479*sin(a)),(.017,.015,.017),10)
    for j in range(3):
        path('Portal mist','SpiritGlass',lambda t:(.32*cos(TAU*t+j*2)*sin(pi*t),-.035,.807+.34*sin(TAU*t+j*2)*sin(pi*t)),.004,32,5)
    box('Sect plaque',gold,(0,-.306,1.42),(.54,.036,.176))
    box('Sect plaque',tile,(0,-.331,1.42),(.516,.025,.148))
    # Original mountain seal: three peaks between paired cloud flourishes.
    for j in [-1,0,1]:
        x=j*.09
        tube('Seal calligraphy',gold,[(x-.045,-.35,1.382),(x-.009,-.35,1.454+.018*(j==0)),(x+.042,-.35,1.39)],.008)
