from pathlib import Path
import math, random
from math import sin,cos,pi
import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[3]
T=2*pi
M={}
def material(name,c,r=.5,metal=0,grain=0,sheen=0,sss=0,glow=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*c,1);m.use_nodes=True
    tree=m.node_tree; p=tree.nodes.get('Principled BSDF')
    for key,val in [('Base Color',(*c,1)),('Roughness',r),('Metallic',metal),('Sheen Weight',sheen),('Subsurface Weight',sss),('Emission Color',(*c,1)),('Emission Strength',glow)]:
        p.inputs[key].default_value=val
    p.inputs['Subsurface Scale'].default_value=.009
    tc=tree.nodes.new('ShaderNodeTexCoord')
    def noise(scale):
        n=tree.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=3
        tree.links.new(tc.outputs['Object'],n.inputs['Vector']);return n
    n=noise(14 if name!='Jade' else 73)
    ramp=tree.nodes.new('ShaderNodeValToRGB')
    for e,k in zip(ramp.color_ramp.elements,[.68,1.14]):e.color=(*(min(1,x*k) for x in c),1)
    tree.links.new(n.outputs['Fac'],ramp.inputs[0]);tree.links.new(ramp.outputs[0],p.inputs['Base Color'])
    if grain:
        bump=tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.17;bump.inputs['Distance'].default_value=grain
        tree.links.new(noise(800).outputs['Fac'],bump.inputs['Height']);tree.links.new(bump.outputs[0],p.inputs['Normal'])
    M[name]=m;return m

def setup():
    for args in [('Skin',(.56,.30,.199),.49,0,.00048,0,.09),('Lip',(.35,.113,.085),.49),('Hair',(.014,.009,.011),.49),('Hair glint',(.043,.027,.023),.38),('Sclera',(.65,.58,.49),.28),('Iris',(.065,.029,.012),.24),('Pupil',(.005,.003,.003),.16),('Pearl',(.87,.76,.54),.32),
        ('Ivory',(.77,.64,.46),.55,0,.00065,.35),('Garnet',(.161,.014,.024),.63,0,.00072,.20),('Plum',(.076,.014,.025),.57,0,.0007,.25),('Thread',(.66,.39,.119),.39,.53),('Gold',(.61,.352,.106),.29,.82),('Bronze',(.214,.117,.047),.37,.73),('Leather',(.071,.031,.023),.54,0,.0008),('Jade',(.078,.32,.249),.24,.08,.0004,0,.12),('Basalt',(.032,.063,.058),.47,.14,.002),('Halo',(.85,.49,.13),.25,.62,0,0,0,.62)]:
        material(*args)

def grid(name,mat,nu,nv,fn,thick=0):
    pts=[fn(i/nu,j/nv) for j in range(nv+1) for i in range(nu+1)]
    faces=[(k,k+1,k+nu+2,k+nu+1) for j in range(nv) for i in range(nu) for k in [j*(nu+1)+i]]
    me=bpy.data.meshes.new(name);me.from_pydata(pts,[],faces);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob);me.materials.append(M[mat])
    for f in me.polygons:f.use_smooth=True
    if thick:
        mod=ob.modifiers.new('Folded edge thickness','SOLIDIFY');mod.thickness=thick
    return ob
def paths(name,mat,lines,radius):
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=radius;cu.bevel_resolution=2
    for points in lines:
        s=cu.splines.new('POLY');s.points.add(len(points)-1)
        for p,v in zip(s.points,points):p.co=(*v,1)
    ob=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(ob);cu.materials.append(M[mat]);return ob
def bead(name,mat,loc,scale):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=18,location=loc)
    o=bpy.context.object;o.name=name;o.scale=scale;o.data.materials.append(M[mat])
    for f in o.data.polygons:f.use_smooth=True
    return o
def curve(fn,n=60):return [fn(i/n) for i in range(n+1)]
def circle(name,mat,loc,r,wire,vertical=False):
    x,y,z=loc
    pts=curve(lambda t:(x+r*cos(T*t),y if vertical else y+r*sin(T*t),z+r*sin(T*t) if vertical else z),144)
    return paths(name,mat,[pts],wire)
def layer(name):
    col=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(col)
    bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection.children[col.name]
