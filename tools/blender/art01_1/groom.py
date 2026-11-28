from studio import *

def groom():
    """Tapered guide bundles follow the scalp and continue down the back."""
    rng=random.Random(731)
    materials=[material('Ink hair',(.009,.006,.006),.57),material('Chestnut strands',(.027,.015,.012),.50),
               material('Ash strands',(.050,.034,.029),.55)]
    bundles=[]
    for m in materials:
        cu=bpy.data.curves.new(m.name,'CURVE');cu.dimensions='3D';cu.bevel_depth=.00062;cu.bevel_resolution=1
        ob=bpy.data.objects.new(m.name,cu);bpy.context.collection.objects.link(ob);cu.materials.append(m);bundles.append(cu)
    def strand(points,width,color):
        spline=bundles[color].splines.new('POLY');spline.points.add(len(points)-1)
        for j,(pt,co) in enumerate(zip(spline.points,points)):
            t=j/(len(points)-1);pt.co=(*co,1)
            pt.radius=width*min(1,.12+t*22)*max(.045,min(1,(1-t)*8))
    for k in range(95):
        root=T*k/95
        for j in range(30):
            a0=root+(j+rng.random())*T/(95*30)
            start=-.39-.87*sin(a0)-.12*cos(2*a0)+.06*sin(3*a0)+rng.uniform(-.048,.045)
            lift=rng.uniform(.001,.006)+.002*cos(k)
            points=[]
            for h in range(36):
                t=h/35
                a=a0+.50*t+.11*sin(pi*t)+.05*cos(k*.43)*sin(pi*t)
                b=start+(1.43-start)*t
                points.append(((.091+lift)*cos(b)*cos(a),-.044+(.106+lift)*cos(b)*sin(a)+.022*t*t,1.686+(.125+lift)*sin(b)))
            strand(points,rng.uniform(1.7,3.1),rng.choices([0,1,2],[80,18,2])[0])
    for k in range(58):
        angle=T*k/58
        for j in range(18):
            lateral=rng.uniform(-.010,.010);depth=rng.uniform(-.007,.007)
            length=.53+.21*(.5+.5*cos(angle))+.05*sin(4*angle)+rng.uniform(-.026,.026)
            def fall(t):
                spread=min(1,t*6)
                return ((.019+.081*spread)*cos(angle)+lateral+.053*t*t+.017*sin(7*t+angle)*t,
                        .008+.18*sin(pi*t*.57)+(.012+.029*spread)*sin(angle)+depth+.055*t,
                        1.816-length*t)
            strand(curve(fall,49),rng.uniform(1.4,3.0),rng.choices([0,1,2],[80,19,1])[0])
    for s in [-1,1]:
        for j in range(42):
            a=rng.random();l=.096+.12*a
            strand(curve(lambda t:(s*(.069+.022*sin(pi*t*.85)+.004*a+.009*t*t),
                                   -.113+.027*t+.006*sin(5*t+a),1.722+.014*a-l*t),39),1.35,0)
