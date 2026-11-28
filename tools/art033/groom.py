"""Retopologise the two main grooms by sampling the sixth master's guide curves."""
import bpy, math
import numpy as np
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
WORK=ROOT/'.local-ai/art033'

def guides():
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/'art/source/art03_1/sect-master-vi-portable.blend'),use_scripts=False)
    assert {im.name for im in bpy.data.images if im.packed_file}=={'court-brocade.png'}
    groups={}
    for name in ('Ink hair','Chestnut strands','Ash strands'):
        for curve in bpy.data.objects[name].data.splines:
            points=np.array([p.co.xyz[:] for p in curve.points])
            groups.setdefault(len(points),[]).append(points)
    groups['beard']=[]
    for obj in bpy.context.scene.objects:
        if obj.type=='CURVE' and obj.name.startswith(('Mandarin moustache','Warm beard filaments','Transition whiskers')):
            for spline in obj.data.splines:
                pts=np.array([p.co.xyz[:] for p in spline.points])
                if len(pts)>3:groups['beard'].append(pts)
    print("Guide populations", {k:len(v) for k,v in groups.items()},flush=True)
    return groups

def groom(groups,level=0):
    vertices=[];faces=[]
    layout=[[(36,210,26),(50,92,32)],[(36,48,12),(50,35,14)],[(36,32,9),(50,24,9)]]
    for length,columns,rows in layout[level]:
        arr=np.array(groups[length]);at=arr[:,0 if length==36 else 10,:]
        angles=np.arctan2(at[:,1]-(-.044 if length==36 else np.mean(at[:,1])),at[:,0]-np.mean(at[:,0]))
        order=np.argsort(angles);arr=arr[order]
        offset=len(vertices)
        for i,section in enumerate(np.array_split(arr,columns)):
            strand=section.mean(axis=0)
            for j,t in enumerate(np.linspace(0,length-1,rows)):
                q=strand[round(t)].copy()
                if length==36:q[:2]=(q[:2]-[0,-.044])*1.018+[0,-.044]
                if length==50:q[2]-=.012*math.sin(2.4*i)*(j/(rows-1))**4
                vertices.append(q)
            for j in range(rows-1):
                a=offset+i*rows+j;b=offset+(i+1)%columns*rows+j
                faces.append((a,b,b+1,a+1))
    # Separate fine tapered locks break the hairline and define both temples.
    for length,stride,width in ([(36,9,.0009),(40,2,.0012),(50,13,.0014)] if level==0 else [(40,6*level,.0018),('beard',10 if level==1 else 70,.0011)]):
        for path in groups[length][::stride]:
            offset=len(vertices)
            step=3 if level==0 else max(1,(len(path)-1)//4)
            for j,q in enumerate(path[::step]):
                t=j*step/(len(path)-1)
                q=q.copy()
                radial=q[:2]-[0,-.044]
                radial/=max(.001,np.linalg.norm(radial))
                q[:2]+=radial*(.0003 if length=='beard' else .0024)
                tangent=np.array([-radial[1],radial[0],0])*width*max(.05,math.sin(math.pi*t)**.6)
                vertices.extend([q-tangent,q+tangent])
                if j:
                    a=offset+2*j;faces.append((a-2,a-1,a+1,a))
    mesh=bpy.data.meshes.new('Combed hair surfaces');mesh.from_pydata(vertices,[],faces);mesh.update()
    obj=bpy.data.objects.new('Combed hair surfaces',mesh);bpy.context.collection.objects.link(obj)
    for f in mesh.polygons:f.use_smooth=True
    return obj
