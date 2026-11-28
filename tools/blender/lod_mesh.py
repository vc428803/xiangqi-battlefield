"""Shared geometry utilities for web LOD export."""
import bpy
from bake_lod import activate

def duplicate(obj):
    d=obj.copy();d.data=obj.data.copy()
    bpy.context.collection.objects.link(d)
    return d

def batch(objects,name):
    activate(objects[0])
    for obj in objects:obj.select_set(True)
    bpy.ops.object.join()
    objects[0].name=name
    return objects[0]

def triangles(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)
