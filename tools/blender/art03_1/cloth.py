"""Simulate six low-resolution sewing patterns and transfer their settled poses."""
import bpy, math, json
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

def garments():
    return sorted((o for o in bpy.context.scene.objects if o.name.startswith(('Lined elbow sleeve','Pearl silk long robe','Crane court outer mantle'))),key=lambda o:o.name)

def simulate(tmp):
    scene=bpy.context.scene
    body=next(o for o in scene.objects if o.name.startswith('Sect master'))
    body.modifiers.new('Posed skin collision','COLLISION')
    body.collision.thickness_outer=.003
    guides=[]
    for o in garments():
        sleeve=o.name.startswith('Lined')
        nu,nv=(96,68) if sleeve else (170,86)
        a,b=(24,17) if sleeve else (40,28)
        closed=sleeve or o.name.startswith('Pearl')
        cols=a if closed else a+1
        pts=[o.data.vertices[round(j*nv/b)*(nu+1)+round(i*nu/a)].co.copy() for j in range(b+1) for i in range(cols)]
        faces=[(j*cols+i,j*cols+(i+1)%cols,(j+1)*cols+(i+1)%cols,(j+1)*cols+i) for j in range(b) for i in range(a)]
        me=bpy.data.meshes.new(o.name+' pattern');me.from_pydata(pts,[],faces);me.update()
        proxy=bpy.data.objects.new(o.name+' simulation',me);scene.collection.objects.link(proxy)
        pins=proxy.vertex_groups.new(name='Shoulder and upper elbow rail' if sleeve else 'Waist and bodice')
        for j in range(b+1):
            row=pts[j*cols:(j+1)*cols];low=min(v.z for v in row);high=max(v.z for v in row)
            for i,p in enumerate(row):
                t=j/b
                if sleeve:
                    elevation=(p.z-low)/max(.001,high-low)
                    w=max(1-min(1,t*4),min(1,max(0,(elevation-.55)*2.8))*(1-.22*t))
                else:w=min(1,max(0,(p.z-.60)/.37))
                if w:pins.add([j*cols+i],w,'REPLACE')
        cloth=proxy.modifiers.new('Gravity drape','CLOTH')
        cfg=cloth.settings;cfg.vertex_group_mass=pins.name;cfg.quality=6;cfg.mass=.19 if sleeve else .30
        cfg.tension_stiffness=28;cfg.compression_stiffness=20;cfg.shear_stiffness=12;cfg.bending_stiffness=.9
        cfg.time_scale=.58
        cloth.collision_settings.distance_min=.003
        guides.append((o,proxy,pts,nu,nv,a,b,cols))
    # Floor at the top of the display plinth.
    bpy.ops.mesh.primitive_plane_add(size=4,location=(0,0,-.005))
    floor=bpy.context.object;floor.modifiers.new('Hem floor','COLLISION')
    for f in range(1,22):scene.frame_set(f)
    dg=bpy.context.evaluated_depsgraph_get(); skin=BVHTree.FromObject(body,dg)
    changes={};report={}
    for o,proxy,pts,nu,nv,a,b,cols in guides:
        ev=proxy.evaluated_get(dg)
        delta=[v.co-p for v,p in zip(ev.data.vertices,pts)]
        moves=[]
        for j in range(nv+1):
            y=j*b/nv;j0=min(b-1,int(y));fy=y-j0
            for i in range(nu+1):
                x=i*a/nu;i0=min(a-1,int(x));fx=x-i0
                def row(k):return delta[k*cols+i0].lerp(delta[k*cols+(i0+1)%cols],fx)
                d=row(j0).lerp(row(j0+1),fy)
                if d.length>.10:d=d.normalized()*.10
                p=o.data.vertices[j*(nu+1)+i].co
                q=p+d*.72
                if o.name.startswith('Lined'):
                    loc,n,_,_=skin.find_nearest(q)
                    distance=(q-loc).dot(n)
                    if distance<.004:q+=n*min(.038,.004-distance)
                moves.append(tuple(q-p))
        changes[o.name]=np.asarray(moves)
        report[o.name]={'solver_max_mm':round(1000*max(v.length for v in delta),2),'transfer_mean_mm':round(1000*np.linalg.norm(changes[o.name],axis=1).mean(),2)}
    np.savez_compressed(tmp/'drape.npz',**changes)
    (tmp/'simulation.json').write_text(json.dumps(report,indent=2))

def settle(tmp):
    changes=np.load(tmp/'drape.npz')
    # Interpolate one continuous displacement field through both sides of each
    # lined garment. Independent solver poses can pull the facing through the shell.
    changes=dict(changes)
    sleeves=[o for o in garments() if o.name.startswith('Lined')]
    for inner,outer in zip(sleeves[::2],sleeves[1::2]):
        tree=KDTree(2*69*13)
        vectors=[]
        for panel in (inner,outer):
            for row in range(0,69,3):
                for col in range(0,96,8):
                    i=row*97+col
                    tree.insert(panel.data.vertices[i].co,len(vectors))
                    vectors.append(Vector(changes[panel.name][i]))
        tree.balance()
        for panel in (inner,outer):
            for v in panel.data.vertices:
                near=tree.find_n(v.co,18)
                weights=[math.exp(-(d/.077)**2) for _,_,d in near]
                shift=sum((vectors[idx]*w for (_,idx,_),w in zip(near,weights)),Vector())/sum(weights)
                changes[panel.name][v.index]=shift*.78
    samples=[];offsets=[]
    for obj in garments():
        disp=changes[obj.name]
        for v,d in zip(obj.data.vertices,disp):
            samples.append(v.co.copy());offsets.append(Vector(d))
        key=obj.shape_key_add(name='Tailoring rest')
        pose=obj.shape_key_add(name='Cloth | frame 21 and skin clearance')
        for pt,v,d in zip(pose.data,key.data,disp):pt.co=v.co+Vector(d)
        pose.value=1
    tree=KDTree(len(samples))
    for i,p in enumerate(samples):tree.insert(p,i)
    tree.balance()
    # Transport nearby bindings and embroidery with their supported fabric.
    for obj in bpy.context.scene.objects:
        if not obj.name.startswith(('Brocade cuff','Cuff couched','Facing honeysuckle','Woven border','Embroidered lotus','Climbing laurel','Mantle piping','Cloud braid','Hanging split','Couched mountain')):continue
        points=obj.data.vertices if obj.type=='MESH' else [p for s in obj.data.splines for p in s.points]
        for pt in points:
            p=pt.co.xyz.copy(); near=tree.find_n(p,4)
            weights=[1/(d+.001)**2 for _,_,d in near]
            shift=sum((offsets[index]*w for (_,index,_),w in zip(near,weights)),Vector())/sum(weights)
            if near[0][2]<.085:
                if obj.type=='MESH':pt.co=p+shift
                else:pt.co=(*(p+shift),pt.co.w)
