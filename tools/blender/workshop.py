"""Parametric surfaces use Blender Z up and face -Y. UVs follow each surface."""
import math
from math import sin, cos, pi
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
TAU = 2*pi
MATS = {}
parts = {}
detail = 1

def material(name, rgb, rough=.55, metal=0, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs['Base Color'].default_value = (*rgb,1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    p.inputs['Emission Color'].default_value = (*rgb,1)
    p.inputs['Emission Strength'].default_value = glow
    m.diffuse_color = (*rgb,1)
    MATS[name] = m
    return m

def texture(mat, size, cloth):
    # Periodic brocade wave or weathered mineral grain in authored UV space.
    y,x = np.indices((size,size),dtype=np.float32)*TAU/size
    rng = np.random.default_rng(224)
    ribbon = np.cos(8*x+1.9*np.sin(6*y)) + np.cos(6*y+1.1*np.sin(8*x))
    if cloth:
        shade = .78+.14*(ribbon>1.2)+.06*np.cos(140*x)*np.sin(135*y)
    else:
        shade = .85+.06*ribbon+.07*np.cos(3*x+3*y+2*np.sin(13*x))+.04*rng.normal(size=x.shape)
    rgb=np.array(mat.diffuse_color[:3])
    pixels=np.ones((size,size,4),np.float32)
    pixels[:,:,:3]=np.clip((shade[:,:,None]*rgb)**(1/2.2),0,1)
    im=bpy.data.images.new(mat.name,size,size,alpha=False)
    im.pixels.foreach_set(pixels.ravel())
    im.filepath_raw=str(ROOT/'art/materials'/(mat.name+'.png'))
    im.file_format='PNG';im.save();im.pack()
    node=mat.node_tree.nodes.new('ShaderNodeTexImage');node.image=im
    mat.node_tree.links.new(node.outputs['Color'],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])

def palette(kind):
    MATS.clear();parts.clear()
    material('AntiqueGold',(.61,.378,.105),.31,.76)
    material('Celadon',(.075,.49,.40),.29,.16,.12)
    if kind=='gate':
        texture(material('CloudStone',(.42,.49,.48),.77),2048,False)
        material('VermilionWood',(.175,.051,.032),.46)
        material('NightTile',(.04,.084,.105),.36,.18)
        material('TileLip',(.098,.165,.18),.39,.22)
        material('SpiritGlass',(.078,.47,.47),.24,.19,.64)
    else:
        texture(material('FactionSilk',(.82,.78,.70),.60),1024,True)
        material('MoonSilk',(.80,.74,.60),.58)
        material('InkHair',(.022,.017,.023),.35)
        material('WarmSkin',(.76,.48,.345),.55)
        material('Lips',(.41,.136,.104),.56)

def surface(part, mat, nu,nv,fn,smooth=True):
    verts,faces,uvs,slots,shading=parts.setdefault(part,([],[],[],[],[]))
    start=len(verts)
    for j in range(nv+1):
        for i in range(nu+1):verts.append(tuple(fn(i/nu,j/nv)))
    for j in range(nv):
        for i in range(nu):
            k=start+j*(nu+1)+i
            faces.append((k,k+1,k+nu+2,k+nu+1))
            uvs.extend([(i/nu,j/nv),((i+1)/nu,j/nv),((i+1)/nu,(j+1)/nv),(i/nu,(j+1)/nv)])
            slots.append(mat);shading.append(smooth)

def ell(part,mat,c,r,n=20):
    def point(u,v):
        a,b=u*TAU,(v-.5)*pi
        return (c[0]+r[0]*cos(a)*cos(b),c[1]+r[1]*sin(a)*cos(b),c[2]+r[2]*sin(b))
    surface(part,mat,n*detail,n//2*detail,point)

def tube(part,mat,points,r,n=8):
    pts=[Vector(p) for p in points]
    def point(u,v):
        j=round(v*(len(pts)-1))
        axis=(pts[min(len(pts)-1,j+1)]-pts[max(0,j-1)]).normalized()
        ref=Vector((0,1,0)) if abs(axis.y)<.90 else Vector((0,0,1))
        a=axis.cross(ref).normalized();b=axis.cross(a)
        radius=r(v) if callable(r) else r
        return pts[j]+radius*(a*cos(TAU*u)+b*sin(TAU*u))
    surface(part,mat,n,len(pts)-1,point)

def path(part,mat,fn,r,steps=24,n=8):
    tube(part,mat,[fn(i/steps) for i in range(steps+1)],r,n)

def oval(part,mat,x,y,z,rx,rz,r):
    path(part,mat,lambda t:(x+rx*cos(TAU*t),y,z+rz*sin(TAU*t)),r,48*detail)

def box(part,mat,c,s,bevel=.015):
    # Eight corners per horizontal ring give chamfered edges and bevel highlights.
    a,b,h=(v*.5 for v in s);d=min(bevel,a*.4,b*.4,h*.4)
    def ring(u,v):
        layer=round(v*5); inset=[1,d,0,0,d,1][layer]
        A,B=(0,0) if layer in (0,5) else (a-inset,b-inset)
        edge=min(A,B,d)
        xy=[(A,B-edge),(A-edge,B),(-A+edge,B),(-A,B-edge),(-A,-B+edge),(-A+edge,-B),(A-edge,-B),(A,-B+edge)]
        x,y=xy[round(u*8)%8]
        return c[0]+x,c[1]+y,c[2]+[-h,-h,-h+d,h-d,h,h][layer]
    surface(part,mat,8,5,ring,False)

def finish():
    for part,(verts,faces,uvs,slots,shading) in parts.items():
        mesh=bpy.data.meshes.new(part);mesh.from_pydata(verts,[],faces)
        names=list(dict.fromkeys(slots))
        for m in names:mesh.materials.append(MATS[m])
        mesh.polygons.foreach_set('material_index',[names.index(s) for s in slots])
        mesh.polygons.foreach_set('use_smooth',shading)
        mesh.uv_layers.new().data.foreach_set('uv',np.asarray(uvs,np.float32).ravel())
        mesh.update()
        obj=bpy.data.objects.new(part,mesh);bpy.context.collection.objects.link(obj)
    parts.clear()
