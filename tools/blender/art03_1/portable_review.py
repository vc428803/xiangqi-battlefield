"""Render mobile deliverables exclusively from the two portable masters."""
from pathlib import Path
import bpy
root=Path(__file__).resolve().parents[3]
out=root/'docs/art03_1'/'portable'
out.mkdir(parents=True,exist_ok=True)
for version,path in [(5,'art/source/art03/hybrid-sect-master-portable.blend'),(6,'art/source/art03_1/sect-master-vi-portable.blend')]:
    bpy.ops.wm.open_mainfile(filepath=str(root/path),load_ui=False,use_scripts=False)
    packed={i.name for i in bpy.data.images if i.packed_file}
    assert packed=={'court-brocade.png'},packed
    assert not any(i.source=='FILE' and not i.packed_file for i in bpy.data.images)
    scene=bpy.context.scene
    cameras={o.data.name:o for o in scene.objects if o.type=='CAMERA'}
    views={'front':'front','sleeve':'Shoulder study','face':'face'}
    if version==6:views.update(side='side',back='back',hands='Casting hand.001',left='Resting hand.001',hair='Occipital groom',clay='front')
    for name,camera in views.items():
        if name=='clay':
            clay=bpy.data.materials.new('Matte inspection');clay.diffuse_color=(.36,.36,.36,1)
            bpy.context.view_layer.material_override=clay
        scene.camera=cameras[camera]
        scene.render.resolution_percentage=72
        scene.render.filepath=str(out/f'{version}-{name}.jpg')
        bpy.ops.render.render(write_still=True)
