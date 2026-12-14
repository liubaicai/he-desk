"""Portrait lighting and orthographic views for the actual 3D meshes."""
from core import *
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
def rig_light():
    sc=bpy.context.scene
    sc.render.engine='CYCLES'
    sc.cycles.samples=10
    sc.cycles.use_denoising=True
    sc.cycles.max_bounces=3
    sc.cycles.diffuse_bounces=1
    sc.render.resolution_percentage=100
    sc.render.image_settings.file_format='PNG'
    sc.view_settings.view_transform='Standard'
    sc.view_settings.exposure=-.36
    sc.world=bpy.data.worlds.new('Daylight')
    sc.world.use_nodes=True
    nt=sc.world.node_tree
    bg=nt.nodes.get('Background')
    bg.inputs[1].default_value=1.
    mix=nt.nodes.new('ShaderNodeMixRGB')
    mix.inputs[1].default_value=(.49,.49,.5,1)
    mix.inputs[2].default_value=(*rgb('faf3e8'),1)
    ray=nt.nodes.new('ShaderNodeLightPath')
    nt.links.new(ray.outputs['Is Camera Ray'],mix.inputs[0])
    nt.links.new(mix.outputs[0],bg.inputs[0])
    for label,xyz,p,size,hue in [('Softbox',(-1.55,-2,2.1),66,2.35,(1.,.962,.93)),
                              ('Bounce',(1.5,-1.8,1.25),32,2.0,(.93,.97,1)),
                              ('Edge',(.9,1.3,1.97),68,1.9,(1,.89,.77))]:
        emitter=bpy.data.lights.new(label,'AREA')
        emitter.shape='DISK'
        emitter.size=size
        emitter.energy=p
        emitter.color=hue
        ob=add(label,emitter,'95  灯光与镜头')
        ob.location=xyz
        aim(ob,(0,0,.62))
        ob.hide_set(True)
    cam=add('Portrait',bpy.data.cameras.new('Turntable'),'95  灯光与镜头')
    cam.data.type='ORTHO'
    sc.camera=cam
    cam.hide_set(True)
    camera(0,.506,1.14,780,1200)
def camera(deg,z,scale,w,h,elev=0):
    sc=bpy.context.scene
    cam=sc.camera
    a=radians(deg)
    cam.location=(3*sin(a),-3*cos(a),z+elev)
    aim(cam,(0,0,z))
    cam.data.ortho_scale=scale
    sc.render.resolution_x=w
    sc.render.resolution_y=h
def shoot(path,samples=8):
    sc=bpy.context.scene
    sc.render.filepath=str(path)
    sc.cycles.samples=samples
    bpy.ops.render.render(write_still=True)
def pose(r,yaw=8.6,tilt=-3.65,tip=-1):
    b=r.pose.bones['head']
    q=b.bone.matrix_local.to_quaternion()
    b.rotation_quaternion=q.inverted()@Euler(tuple(radians(a) for a in (tip,tilt,yaw)),'XYZ').to_quaternion()@q
    bpy.context.view_layer.update()
