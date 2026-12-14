"""Orthographic review cameras and a soft studio set for the editable scene."""
from math import cos, radians, sin
import bpy
from mathutils import Vector

from geometry import rgb


def look(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z', 'Y').to_euler()


def studio():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3
    sc.cycles.diffuse_bounces = 1
    sc.cycles.seed = 4
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.exposure = -.19
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.film_transparent = False
    sc.world = bpy.data.worlds.new("Soft daylight")
    sc.world.use_nodes = True
    tr = sc.world.node_tree
    bg = tr.nodes.get("Background")
    bg.inputs[1].default_value = 1.
    mx = tr.nodes.new("ShaderNodeMixRGB")
    lp = tr.nodes.new("ShaderNodeLightPath")
    mx.inputs[1].default_value = (.47, .46, .45, 1.)
    mx.inputs[2].default_value = (*rgb('F5EFE4'), 1.)
    lp.location = (-850, 0)
    mx.location = (-470, 0)
    tr.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0])
    tr.links.new(mx.outputs[0], bg.inputs[0])
    collection = bpy.data.collections.new("90   Studio")
    sc.collection.children.link(collection)
    for name, loc, energy, size, color in [
            ("Key", (-1.45, -2.3, 2.4), 66, 2.6, (1, .965, .94)),
            ("Fill", (1.8, -1.75, 1.45), 34, 2.5, (.945, .975, 1)),
            ("Back", (.65, 1.85, 1.8), 83, 2.1, (1, .965, .9))]:
        data = bpy.data.lights.new(name, 'AREA')
        data.energy, data.size, data.color = energy, size, color
        lamp = bpy.data.objects.new(name, data)
        collection.objects.link(lamp)
        lamp.location = loc
        look(lamp, (0, 0, .6))
        lamp.hide_set(True)
    cam = bpy.data.objects.new("Portrait", bpy.data.cameras.new("Portrait"))
    collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = 'ORTHO'
    cam.hide_set(True)
    camera(0, .515, 1.18, 850, 1280)


def camera(angle, height, scale, width, rows, elevation=0):
    sc = bpy.context.scene
    cam = sc.camera
    a = radians(angle)
    cam.location = (3*sin(a), -3*cos(a), height+elevation)
    look(cam, (0, 0, height))
    cam.data.ortho_scale = scale
    sc.render.resolution_x, sc.render.resolution_y = width, rows


def render(path, samples=24):
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
