"""Edit existing portrait curves, ocular rim and material response in place."""
import math,random,bpy
from mathutils import Vector

def portrait():
    rng=random.Random(6101)
    for o in bpy.context.scene.objects:
        if o.name in ('Ink hair','Chestnut strands','Ash strands'):
            for line in o.data.splines:
                pts=line.points;root=pts[0].co.copy();end=pts[-1].co
                phase=rng.uniform(-3,3);width=rng.uniform(.52,1.12)
                for i,p in enumerate(pts):
                    t=i/(len(pts)-1)
                    if root.y<-.064 and root.z>1.66:
                        f=(1-t)**5
                        p.co.z+=f*(.0035*math.sin(root.x*90)+.0016*math.cos(phase))
                        p.co.x+=.0019*f*math.sin(phase)
                        p.radius*=width*min(1,.14+9*t)
                    elif end.z<1.46:
                        p.co.x+=.014*t*t*math.sin(phase*.22+root.x*32+4*t)
                        p.co.z-=.015*t*t*(.5+.5*math.cos(phase))
                        p.radius*=width
        if o.name.startswith(('Mandarin moustache','Warm beard filaments','Transition whiskers')):
            for line in o.data.splines:
                pts=line.points;start=pts[0].co.xyz.copy();brow=start.z>1.66
                length=rng.uniform(.69,1.13);width=rng.uniform(.33,.95)
                for i,p in enumerate(pts):
                    t=i/(len(pts)-1);co=start+(p.co.xyz-start)*length
                    co.y+=.00045*(1-t)**3
                    if not brow:co.x+=.00065*math.sin(t*math.pi)*math.sin(start.x*700)
                    p.co=(*co,1);p.radius*=width*(.22+.78*min(1,t*5))
        # Lower the upper lid and raise the lower lid at the apex. Corners stay anchored.
        if o.name.startswith('Orbital lid fold'):
            coords=[v.co for v in o.data.vertices]
            upper=coords[-31].z>coords[30].z
            for v in o.data.vertices:
                row,col=divmod(v.index,61)
                v.co.z+=(-.00135 if upper else .00055)*math.sin(math.pi*col/60)*(1-row/10)**2
        if o.name.split('.')[0] in ('Iris','Pupil','Limbus'):
            o.location.x+=.0012;o.location.z+=.00045
        if o.name.startswith('Upper lash roots'):
            for spline in o.data.splines:
                for i,p in enumerate(spline.points):p.co.z-=.0012*math.sin(math.pi*i/(len(spline.points)-1))
    for name,rough,spec in [('Skin',.49,.29),('Ivory',.50,.30),('Garnet',.52,.28),('Thread',.40,.36),('Gold',.31,.36),('Jade',.24,.42),('Ink hair',.48,.26),('Chestnut strands',.46,.28),('Sable beard',.67,.22)]:
        mat=bpy.data.materials.get(name)
        if not mat:continue
        tree=mat.node_tree;shader=tree.nodes.get('Principled BSDF')
        shader.inputs['Specular IOR Level'].default_value=spec
        socket=shader.inputs['Roughness']
        if socket.is_linked and socket.links[0].from_node.type=='VALTORGB':
            for stop,f in zip(socket.links[0].from_node.color_ramp.elements,[-.07,.08]):stop.color=(rough+f,)*3+(1,)
        else:socket.default_value=rough
        if name=='Skin':shader.inputs['Subsurface Scale'].default_value=.0035
        if name=='Jade':shader.inputs['Coat Weight'].default_value=.19
