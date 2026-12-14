"""Render the studio turntable in Workbench, with its original Idle animation."""
import sys,math,bpy
from pathlib import Path
from mathutils import Vector
sc=bpy.context.scene
out=Path(__file__).resolve().parents[2]/'preview/atelier/orbit'
out.mkdir(parents=True,exist_ok=True)
sc.render.engine='BLENDER_WORKBENCH'
sc.view_settings.exposure=0
sc.world.color=(.85,.80,.721)
s=sc.display.shading
s.light='STUDIO'
s.studio_light='paint.sl'
s.color_type='TEXTURE'
s.show_object_outline=False
s.show_specular_highlight=True
s.background_type='WORLD'
sc.display.render_aa='8'
sc.render.resolution_x=720
sc.render.resolution_y=1024
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGB'
sc.render.image_settings.compression=12
sc.camera.data.ortho_scale=1.128
sc.render.fps=24
count=144
def orbit(frame):
    a=(frame-1)*math.tau/count
    sc.camera.location=(3*math.sin(a),-3*math.cos(a),.50+.18*(1-math.cos(a)))
    sc.camera.rotation_euler=(Vector((0,0,.502))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
for frame in ([1,22,40,73] if '--still' in sys.argv else range(1,count+1)):
    sc.frame_set(frame)
    orbit(frame)
    sc.render.filepath=str(out/f'f{frame:03d}.png')
    bpy.ops.render.render(write_still=True)
