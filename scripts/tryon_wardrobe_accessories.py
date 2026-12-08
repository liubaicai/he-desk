"""Accessory geometry which is registered to the existing GirlRig bind pose."""
import bpy,bmesh
import math,random
from mathutils import Vector
from tryon_girl_shape import P,tile,AW,AH
def isolate(source,name,shoes):
    ob=source.copy();ob.data=source.data.copy();bpy.context.collection.objects.link(ob);ob.name=name
    bm=bmesh.new();bm.from_mesh(ob.data)
    remain=set(bm.verts);remove=[]
    while remain:
        queue=[remain.pop()]; found=[]
        while queue:
            v=queue.pop();found.append(v)
            for e in v.link_edges:
                w=e.other_vert(v)
                if w in remain:remain.remove(w);queue.append(w)
        is_shoe=min(v.co.z for v in found)<.01
        if is_shoe!=shoes:remove+=found
    assert 0<len(remove)<len(bm.verts),'expected shoes and socks to be distinct shells'
    bmesh.ops.delete(bm,geom=remove,context='VERTS');bm.to_mesh(ob.data);bm.free()
    ob.data.name=name
    return ob

def accessories(original,mat,color,loft,line,bind,pos,asset,sc):
    def textured(name,path,emission=0):
        m=mat(name,'FFFFFF',.85);nt=m.node_tree
        shader=nt.nodes.get('Principled BSDF')
        tx=nt.nodes.new('ShaderNodeTexImage')
        tx.image=bpy.data.images.load(str(asset/'textures'/path));tx.image.pack()
        nt.links.new(tx.outputs['Color'],shader.inputs['Base Color'])
        if emission:
            nt.links.new(tx.outputs['Color'],shader.inputs['Emission Color'])
            shader.inputs['Emission Strength'].default_value=emission
        return m
    socks=isolate(original,'Body_Socks',False)
    socks['avatarPart']='Body_Socks'
    mary=isolate(original,'Garment_mary-jane',True)
    mary['wardrobePart']='mary-jane'
    if 'avatarPart' in mary:del mary['avatarPart']
    mary.data.materials.clear();mary.data.materials.append(textured('MARY_Fabric','mary-jane-color.jpg',.24))
    for poly in mary.data.polygons:poly.material_index=0
    for p in mary.data.polygons:
        side='L' if sum(mary.data.vertices[i].co.x for i in p.vertices)>0 else 'R'
        tx,ty,_,_=tile(list(P).index('shoe'+side))
        for k in p.loop_indices:
            uv=mary.data.uv_layers.active.data[k].uv
            x=uv.x*AW; y=(1-uv.y)*AH
            uv.x=(x-(tx-5)+(0 if side=='R' else 384))/768
            uv.y=1-(y-(ty-4))/748
    bpy.data.objects.remove(original,do_unlink=True)

    sock=mat('SOCK_Foot','E9DBC7',.94)
    web=mat('SNEAKER_Fabric','6F8E9E',.84)
    rubber=mat('SNEAKER_Rubber','E9D9BF',.69)
    sole=mat('SNEAKER_Tread','9C7E5F',.80)
    laces=mat('SNEAKER_Laces','F0E4D4',.91)
    trim=mat('SNEAKER_Trim','537585',.76)
    for side,c in [('L',346),('R',213)]:
        w=lambda y, side=side:{'foot.'+side:1}
        def rows(points):return [(y,c-r,c+r,f,b) for y,r,f,b in points]
        loft('Sock toe '+side,rows([(912,34,717,815),(926,34,706,820),
             (949,36,680,818),(966,37,668,819),(978,31,673,817)]),sock,w,'Base_SockedFeet',around=48)
        upper=loft('Canvas low top '+side,rows([(911,24,727,807),(920,38,713,823),
             (930,40,699,827),(942,43,681,830),(953,46,662,830),(966,47,658,830),(978,43,661,826)]),
             web,w,'canvas-sneaker',around=60,step=5)
        loft('Cream midsole '+side,rows([(957,46,662,831),(961,47,656,833),
            (976,47,656,833),(983,45,660,830)]),rubber,w,'canvas-sneaker',around=60)
        loft('Gum tread '+side,rows([(978,44,661,828),(982,44,662,828)]),sole,w,'canvas-sneaker',around=60)
        # The toe is a material region of the upper, not a protruding overlaid shell.
        upper.data.materials.append(rubber)
        for poly in upper.data.polygons:
            dep=776+955*poly.center.y
            height=982-955*poly.center.z
            if dep<699 and height>937:poly.material_index=1
        for j in range(3):
            y=923+j*7;d=710-j*9
            line('Flat laces '+side,[(c-26,y,d+15),(c-10,y-3,d+5),(c+10,y-3,d+5),(c+26,y,d+15)],2.4,laces,w,'canvas-sneaker')
        line('Heel pull tab '+side,[(c,920,820),(c,907,820),(c,912,826),(c,941,830)],
             3.7,trim,w,'canvas-sneaker')

    knit=textured('BEANIE_Fabric','beanie-color.jpg')
    pom=mat('BEANIE_Pom','EFDDC2',.91)
    hw=lambda y:{'head':1}
    N=128
    def capmesh(name,rings,g,palette,atlas_part=None,close=False):
        vv=[co for ring in rings for co in ring]
        m=bpy.data.meshes.new(name);faces=[];uv=[]
        for j in range(len(rings)-1):
            v0=j/(len(rings)-1);v1=(j+1)/(len(rings)-1)
            # Pixel row bounds of independent islands (from image top).
            p0,p1=atlas_part or (0,511)
            vv0=1-(p0+(p1-p0)*v0)/512;vv1=1-(p0+(p1-p0)*v1)/512
            for i in range(N):
                k=j*N+i; z=j*N+(i+1)%N
                faces.append((k,k+N,z+N,z))
                uv.append(((i/N,vv0),(i/N,vv1),((i+1)/N,vv1),((i+1)/N,vv0)))
        if close:
            faces.append(tuple(range(N)));uv.append(tuple((.5,.5) for i in range(N)))
        m.from_pydata(vv,[],faces);m.update()
        lay=m.uv_layers.new(name='Accessory UV')
        for f,uvs in zip(m.polygons,uv):
            f.use_smooth=len(f.vertices)==4
            for li,u in zip(f.loop_indices,uvs):lay.data[li].uv=u
        o=bpy.data.objects.new(name,m);sc.collection.objects.link(o);return bind(o,palette,hw,g)
    def petal(t,a):
        return 1+.018*math.cos(a*9+1.15*math.sin(t*15))+.012*math.cos(a*18+2*math.sin(t*16))
    def angle(i):return (i/N+.5)*math.tau
    def brim(a):return 145-39*math.cos(a)-2*math.cos(2*a)+10*max(0,-math.sin(a))*max(0,math.cos(a))
    crown=[]
    for j in range(45):
        t=j/44
        ring=[]
        for i in range(N):
            a=angle(i);y=-8+(brim(a)-34+8)*(t**1.0)
            width=(.045+.955*math.sin(t*math.pi*.5)**.63)*petal(t,a)
            ring.append(pos(278+139*math.sin(a)*width,y,784-140*math.cos(a)*width))
        crown.append(ring)
    capmesh('Cable-knit crown',crown,'knit-beanie',knit,(5,306),True)
    cuff=[]
    for j in range(23):
        t=j/22
        ring=[]
        for i in range(N):
            a=angle(i)
            outside=1+.027*math.sin(math.pi*t)+.012*math.cos(a*64)
            y=brim(a)-43+43*t
            # Excess diameter over the original hair/clip silhouette leaves no scalp pokethrough.
            ring.append(pos(278+(143+4*t)*outside*math.sin(a),y,784-(144+3*t)*outside*math.cos(a)))
        cuff.append(ring)
    # Roll the terminal edge under as a true thick rim instead of a plane.
    for t in (.30,.72,1.0):
        cuff.append([pos(278+(147-9*t)*math.sin(a),brim(a)+2*math.sin(t*math.pi)-2*t,
                         784-(147-9*t)*math.cos(a)) for a in [angle(i) for i in range(N)]])
    capmesh('Folded rib-knit band',cuff,'knit-beanie',knit,(319,507))
    # Small cream yarn pompom, tufted geometry. The stem sits into the crown.
    rng=random.Random(44)
    lots=[]
    c=Vector(pos(278,-29,793))
    for k in range(124):
        z=1-2*(k+.5)/124; ang=k*2.3999632; rr=math.sqrt(1-z*z)
        direction=Vector((rr*math.cos(ang),rr*math.sin(ang),z))
        length=.012+rng.random()*.007; base=c+direction*(.023+rng.random()*.005)
        tangent=direction.cross(Vector((0,1,0))).normalized()
        if not tangent.length:tangent=Vector((1,0,0))
        bit=direction.cross(tangent).normalized()
        r=.0042+rng.random()*.0015
        start=len(lots)
        for layer,factor,dist in [(0,.52,-length*.45),(1,1,0),(2,.60,length*.52),(3,.12,length*.82)]:
            for j in range(8):
                a=j*math.tau/8
                lots.append(tuple(base+direction*dist+r*factor*(math.cos(a)*tangent+math.sin(a)*bit)))
    fs=[]
    for k in range(124):
        s=k*32
        for j in range(3):
            for i in range(8):
                a=s+j*8+i;b=s+j*8+(i+1)%8;fs.append((a,b,b+8,a+8))
        fs.append(tuple(s+24+i for i in range(8)))
    mesh=bpy.data.meshes.new('Yarn loops');mesh.from_pydata(lots,[],fs);mesh.update()
    lu=mesh.uv_layers.new(name='Pompom UV')
    for f in mesh.polygons:
        f.use_smooth=True
        for k in f.loop_indices:lu.data[k].uv=(.52,.53)
    ob=bpy.data.objects.new('Pom yarn tufts',mesh);sc.collection.objects.link(ob);bind(ob,pom,hw,'knit-beanie')
    # Underneath the individual tuft lobes, keep a solid yarn ball.
    loft('Pompom core',[(-60,272,284,787,799),(-53,254,302,769,817),(-36,247,309,762,824),(-18,249,307,764,822),(-2,264,292,779,807)],pom,hw,'knit-beanie',around=48,step=5)
    return socks,mary
