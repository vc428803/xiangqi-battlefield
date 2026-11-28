import sys
from pathlib import Path
import bpy
here=Path(__file__).resolve().parent;sys.path.insert(0,str(here))
from cloth import simulate
root=here.parents[2]
bpy.ops.wm.open_mainfile(filepath=str(root/'art/source/art03/hybrid-sect-master-portable.blend'),use_scripts=False,load_ui=False)
output=root/'.local-ai/art03_1'
output.mkdir(parents=True,exist_ok=True)
simulate(output)
