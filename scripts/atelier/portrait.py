"""One sculpted head, with open edge loops for lids and mouth."""
from core import *
FACE='02  头部与表情'
PROFILE=[
(32,.1,786,787,788),(36,28,753,786,816),(52,66,708,785,852),
(77,94,681,784,879),(110,108,666,785,898),(140,111,664,783,908),
(160,106,667,782,905),(174,101,670,782,901),(192,96,670,779,892),
(211,94,665,772,875),(228,89,663,764,859),(242,82,666,758,843),
(255,72.4,666,749,830),(268,59,664,744,822),(275,52.5,665,749,819),
(279,49.4,669,755,820),(282,47.8,682,760,821),(285,46.2,694,767,821.6),
(288,45.6,723,774,822),(291,45.4,728,775,822.4),(296,46.8,728,775,823),
(303,49,725,775,825)]
# Centreline on the side drawing. Each row gives height, front depth and
# half-width of the feature. Keep the local cheek and nostril relief off-axis.
CONTOUR=[(105,667.6,33),(126,663.2,32),(145,663.7,31),(158,664.8,26),
 (165,666.6,23),(169,666.83,20),(173,665.8,20),(177,663,17),
 (180,659.46,17),(184,652.25,15),(187,649.7,14),(191,648,13),
 (195,647.9,13),(198,648.8,12),(201,651.25,10),(203,652.1,10),
 (207,651.8,12),(212,650.55,14),(216,650.0,16),(219,650.22,17),
 (221,651.05,17),(223,653.1,17),(225,655.4,17),(230,658.3,17),
 (239,661.8,17),(242,662.3,18),(245,660.7,18),(248,660.0,20),
 (251,660.7,20),(254,663.0,21),(258,664.6,22),(266,663.95,21),
 (271,664.3,20),(275,665.5,19),(279,669.5,19),(281,674.1,18),
 (282.5,687.51,18),(284.5,693.6,19),(286,702,24),(287,717.2,29),
 (288,722.2,32),(290,725.2,32),(294,727.5,32),(302,725,32)]
def eyes(x):
    # Share the actual lid curves with the iris atlas and the blink poses.
    u=(abs(x)-37.5)/19.5
    h=1-u*u
    a=np.maximum(0.,h) if isinstance(x,np.ndarray) else max(0.,h)
    t=172.55+1.18*u
    return t-(11.64-.92*u)*a**.93,t+(1.74-.59*u)*a**.83
def lips(x):
    u=min(1.,abs(x)/31)
    return 223.32+5.48*u**2.19+.70*ga(x,3.6),228.8+15.19*(1-u**2.24)**.823
def closed_lid(x):
    a,b=eyes(x)
    return a*.4+b*.6+4.1*max(0,1-((abs(x)-37.5)/19.5)**2)
def relief(x,t):
    x=abs(x)
    f=0
    f-=4.9*ga(x-38,27)*ga(t-143,11)
    f+=8.7*ga(x-32,23)*ga(t-164,14)
    f-=10.3*ga(x-45,24)*ga(t-204,25)
    f-=3.72*ga(x-39,19)*ga(t-182,6.45)
    f-=6.1*ga(x,10)*ga(t-176,23)
    f-=16.1*ga(x,13.4)*ga(t-193.8,11.6)
    f-=7.7*ga(x-14,6.3)*ga(t-199,6.3)
    f-=3.7*ga(x,4.3)*ga(t-202,5.5)
    f+=3.8*ga(x-9,4.1)*ga(t-203,2.5)
    f-=3.1*ga(x,15)*ga(t-211,7.8)
    f+=1.0*ga(x,3.2)*ga(t-211,5.5)
    f+=3.25*ga(x-24-(t-213)*.39,5.8)*ga(t-218,16)
    f-=6.1*ga(x,23)*ga(t-222,18)
    f+=6.3*ga(x-31,9)*ga(t-231,10)
    a,b=lips(x)
    f-=5.8*ga(t-a+4.65,7.8)*ga(x,23)
    f-=6.8*ga(t-b-3.4,7.1)*ga(x,22)
    f+=2.0*(ga(t-a,1.9)+ga(t-b,1.95))*ga(x,24)
    f+=.8*ga(t-253,4.8)*ga(x,18)
    a,b=eyes(x)
    f-=2.35*ga(t-a,3.4)*ga(x-37,19)
    f+=.9*ga(t-a+4.4,1.68)*ga(x-39,16.8)
    f-=1.54*ga(t-b,3.25)*ga(x-36,19)
    return f
from functools import lru_cache
@lru_cache(maxsize=4096)
def correction(t):
    d,spread=grad(CONTOUR,t)
    return (d-grad(PROFILE,t)[1]-relief(0,t))*sm(t,105,130),spread
def front(x,t):
    w,f,c,b=grad(PROFILE,t)
    r=abs(x)/w
    shift,spread=correction(t)
    # Shape a round chin and taper the underside back into the neck.
    arc=sqrt(max(0.,1-r*r))
    depth=c-(c-f)*arc
    depth+=sm(t,251,281)*sm(t,292,281)*15*r*r*arc
    return depth+(relief(x,t)+shift*ga(x,spread))*sm(r,1,.73)
def oral_depth(x,v,d):
    # Both the tongue and the mouth lining roll inward behind the lip.
    # Keep a continuous gum between the incisors when seen edge on.
    arch=6.65*sm(v,.01,.145)*sm(v,.345,.121)*(1-.79*ga(x,2.66))
    rim=1.45*sin(pi*v)+arch+1.56*ga(v-.805,.178)*sm(v,1,.884)
    return d+rim*max(0.,cos(pi*x/62))**.64

def make(r,paint=None):
    head=Net()
    yy=[32,33,34,35,36,38,40,43,46]+list(range(49,140,3))+list(range(140,289))+[289,290,292,295,298,303]
    rings=[]
    for j,z in enumerate(yy):
        row=[]
        w=grad(PROFILE,z)[0]
        span=min(w*.825,70)
        for i in range(301):
            a=(i-70) if i<=140 else None
            t=z
            if a!=None:
                # Retain the same 63 mouth vertices on both rims as the
                # jaw narrows. Otherwise the lower lip can separate at a grin.
                fixed=min(31.,span*.74)
                x=a if abs(a)<=fixed else math.copysign(fixed+(abs(a)-fixed)*(span-fixed)/(70.-fixed),a)
                if 143<z<191:
                    l,h=eyes(x)
                    rate=sm(abs(x),11,18)*sm(abs(x),64,57)
                    t+=rate*np.interp(z,[143,161,174,191],[0,l-161,h-174,0])
                if 207<z<259:
                    l,h=lips(x)
                    t+=sm(abs(x),40,31)*np.interp(z,[207,224,242,259],[0,l-224,h-242,0])
                theta=math.asin(x/w)
                if abs(a)>31 and span<70 and t!=z:
                    x=sin(theta)*grad(PROFILE,t)[0]
                d=front(x,t)
            else:
                b0=math.asin(span/w)
                theta=b0+(i-140)/160*(tau-2*b0)
                x=w*sin(theta)
                if cos(theta)>0:d=front(x,t)
                else:
                    w0,f,c,b=grad(PROFILE,t)
                    d=c-(b-c)*cos(theta)
                if theta>tau-b0-.00001:theta=-b0
            d-=max(0,d-771)*.087*sm(t,220,246)*sm(t,274,247)
            # UV seam behind the occiput
            uv=((theta+pi)%tau/tau,(305-t)/274)
            if i==220:uv=(1.,uv[1])
            wt=between('head','jaw',.43*sm(t,230,274)*sm(d,760,690)*sm(t,289,280))
            if t>=258:
                blend=sm(t,261,293)*sm(d,701,760) if t<=285 else sm(t,285,295)+(1-sm(t,285,295))*sm(t,261,293)*sm(d,701,760)
                wt={k:v*(1-blend) for k,v in wt.items()}
                wt['neck']=blend
            k=head.point((x,d,t),wt,uv)
            row.append(k)
            if a!=None:
                if 144<t<190 and 16<abs(x)<60:
                    l,h=eyes(x)
                    if t<=l+.01 or t>=h-.01:
                        amt=clamp(1-abs(t-(l if t<=l+.01 else h))/14)**1.5
                        dst=t+amt*(closed_lid(x)-(l if t<=l+.01 else h))
                        head.morphs.setdefault('Blink'+side(x),{})[k]=(x,d-2.4*amt,dst)
                if abs(x)<56 and 207<t<268:
                    f=ga(x,32)*ga(t-242,16)
                    head.morphs.setdefault('GentleSmile',{})[k]=(x*.987,d+.8*f,t-5.3*f)
                if abs(x)>20 and 180<t<226:
                    f=ga(abs(x)-47,18)*ga(t-199,11)
                    head.morphs.setdefault('CheekRaise',{})[k]=(x,d-f*1.3,t-f*2.1)
        if j:
            for i in range(len(row)-1):
                a=i-70
                if 161<z<=174 and (-57<=a<-18 or 18<=a<57):continue
                if 224<z<=242 and -31<=a<31:continue
                head.faces.append((rings[-1][i],row[i],row[i+1],rings[-1][i+1]))
        rings.append(row)
    # Split seam loops to avoid wrapping the entire atlas across one face.
    for j in range(len(rings)):
        k=rings[j][220]
        loc=head.points[k]
        rings[j].append(len(head.points))
        head.points.append(loc)
        head.uv.append((0.,head.uv[k][1]))
        head.weights.append(head.weights[k])
    ids={row[220]:row[-1] for row in rings}
    head.faces=[tuple(ids.get(k,k) for k in f) if f[0] in ids else f for f in head.faces]
    # Discard the unconnected interior samples of the eye and mouth openings.
    keep=sorted({v for f in head.faces for v in f})
    remap={k:n for n,k in enumerate(keep)}
    head.faces=[tuple(remap[v] for v in f) for f in head.faces]
    head.points=[head.points[k] for k in keep]
    head.uv=[head.uv[k] for k in keep]
    head.weights=[head.weights[k] for k in keep]
    head.morphs={name:{remap[k]:v for k,v in weights.items() if k in remap}
                 for name,weights in head.morphs.items()}
    head.out('Body_Face',FACE,paint or mat('Porcelain','ecc2a4'),r)
    for s in (1,-1):
        for kind,mid,half,fn in [('Eye',37.5,19.5,eyes),('Smile',0,31,lips)]:
            if mid==0 and s<0:continue
            patch=Net()
            def inner(u,v):
                x=mid+(u*2-1)*half
                if mid:x=x*s
                l,b=fn(x)
                z=l*(1-v)+b*v
                d=(1-v)*front(x,l)+v*front(x,b)
                extra=sin(pi*v)*sin(pi*u)
                if mid:return x,d-2.8*extra,z
                return x,oral_depth(x,v,d),z
            patch.grid(39 if mid else 62,14 if mid else 32,inner,'eye'+side(s) if mid else 'head',flip=s<0)
            if paint:
                eyes_mouth(patch,kind,s,mid,r)
            else:patch.out(kind+side(s),FACE,mat('Ivoire','f8ead8') if mid else mat('Bouche','622d25'),r)

def eyes_mouth(patch,kind,s,mid,r):
    u,v=fields(384,192)
    if mid:
        x=18+39*u
        upper,lower=eyes(x)
        z=upper*(1-v)+lower*v
        dx=s*(x-34.44)+.08
        dy=z-168.42
        rho=np.hypot(dx,dy)
        ang=np.arctan2(dy,dx)
        threads=.81+.16*np.cos(39*ang+.2*rho)+.10*np.sin(83*ang-.66*rho)
        iris=tint(color('28130d'),color('905637'),soft(dy,-5,8)*threads)
        iris=tint(iris,color('1f130d'),soft(rho,7.6,10.6))
        iris=tint(iris,color('100b09'),soft(rho,7.5,5.95))
        white=tint(color('874631'),color('ece3d9'),soft(u,.014,.29)*soft(u,.955,.626))
        eye=tint(white,iris,soft(rho,11.84,10.55))
        eye*= (.48+.56*soft(v,0,.48))[...,None]
        # A broad softbox reflection, an off-axis catchlight and the reflected
        # lower lid give the dark iris a rounded cornea at clothing-preview scale.
        eye=tint(eye,color('b7a693'),bell(dy+3.63,2.06)*bell(dx,6.47)*.248)
        eye=tint(eye,color('fff4e7'),bell(dx-3.67,1.78)*bell(dy+1.64,1.66)*.95)
        eye=tint(eye,color('fae4c7'),bell(dx+4.71,1.06)*bell(dy-1.5,1.18)*.33)
        eye=tint(eye,color('ce9166'),bell(dy-3.6+.025*dx**2,.61)*bell(dx,5.8)*.14)
        eye=tint(eye,color('8f4931'),soft(v,.26,.0)*.23)
        eye=tint(eye,color('cd8d70'),soft(v,.90,1.)*.56)
        for i,p in enumerate(patch.points):
            x,d,t=pix(p)
            a,b=eyes(x)
            patch.morphs.setdefault('Blink'+side(s),{})[i]=(x,d+3,closed_lid(x)+.005*(t-a))
        patch.out('Eye'+side(s),FACE,mat('Walnut'+side(s),tex=tex('Walnut'+side(s),eye),light=.18,rough=.39),r)
        lashes=Net()
        def trace(u):
            x=s*(18+u*39)
            a,b=eyes(x)
            return [x,front(x,a)-.35,a-.17,.052+(1.02+.36*u)*sin(pi*u)**.82]
        lashes.path([trace(i/26) for i in range(27)],'head',7,40,aspect=1.45)
        for j in range(14):
            u=.154+.058*j
            x,d,t,w=trace(u)
            h=sin(pi*u)
            length=h*(1+.19*sin(j*2.41))
            lashes.path([[x,d,t,.42],[x+.91*s,d-2.6,t-.36,.305],
                         [x+s*(1.1+2.74*u),d-5.05-2.94*length,t-1.10-1.52*length,.014]],'head',5,5)
        for i,p in enumerate(lashes.points):
            x,d,t=pix(p)
            a,b=eyes(x)
            lashes.morphs.setdefault('Blink'+side(s),{})[i]=(x,d-3.1,t+closed_lid(x)-a)
        lashes.out('Lash'+side(s),FACE,mat('Espresso','593224'),r)
    else:
        inside=tint(color('4a160e'),color('b35342'),soft(v,.25,.87)*soft(abs(u-.5),.49,.244))
        inside=tint(inside,color('a94d37'),soft(v,.17,.0)*.74)
        inside=tint(inside,color('ee8675'),bell(u-.5,.245)*bell(v-.9,.23)*.83)
        inside=tint(inside,color('d98171'),soft(v,.85,.99)*.6)
        def grin(o):
            for k,p in enumerate(o.points):
                x,d,t=pix(p)
                f=ga(x,32)*ga(t-242,16)
                o.morphs.setdefault('GentleSmile',{})[k]=(x*.987,d+f*.8,t-5.3*f)
        grin(patch)
        patch.out('Smile',FACE,mat('Inner lip',tex=tex('Inner',inside),light=.16),r)
        teeth=Net()
        for s in (-1,1):
            for i,(x,w,h) in enumerate([(4.89,4.57,4.82),(13.56,3.20,3.48),(19.8,1.75,1.96)]):
                t=lips(x)[0]
                teeth.ball((x*s,front(x,t)+4.29+i*.19,t+.06-i*.24),(w,2.,h+.51),'head',18,12,-s*(.048+i*.038),.64)
        # Subtle gingival shade at the top, light towards the biting edge.
        tx,ty=fields(96,128)
        pearl=tint(color('b37a61'),color('ffe8cf'),soft(ty,.51,.907))
        teeth.out('Milk_Teeth',FACE,mat('Pearl',tex=tex('Incisors',pearl),light=.18),r)
        tongue=Net()
        def surface(u,v):
            x=(u*2-1)*21.
            l,h=lips(x)
            # Follow the changing inner lip, with a shallow central groove
            # and a low specular ridge at the edge of the smile.
            f=max(0,1-(x/21)**2)
            t=h-(1-v)*6.37*f
            b=(t-l)/(h-l)
            d=oral_depth(x,b,(1-b)*front(x,l)+b*front(x,h))
            d+=.20-.54*f-.14*sin(v*pi)+.095*ga(x,2.4)
            return x,d,t
        tongue.grid(34,7,surface,'head')
        grin(tongue)
        tx,ty=fields(192,64)
        pink=tint(color('983a30'),color('ea806e'),soft(ty,.01,.84)*soft(abs(tx-.5),.51,.26))
        pink=tint(pink,color('ffe5c4'),bell(abs(tx-.5)-.092,.043)*bell(ty-.72,.128)*.85)
        tongue.out('Tongue',FACE,mat('Peach',tex=tex('Peach',pink),light=.16),r)

def ears(r):
    for s in (1,-1):
        cup=Net()
        def pinna(u,v):
            a=tau*u
            p,q=cos(a),sin(a)
            # The helix is wider above the tragus. The lobe rolls forwards and
            # the attachment sinks into the cheek with a shallow root.
            t=210.5+34.0*q*v
            breadth=23.8+2.5*max(0,-q)-3.7*max(0,q)
            y=p*v*breadth-10.6*v*q-2.1*sm(q*v,.51,.94)
            d=782+y
            lateral,down=p*v,q*v
            near=sm(lateral,-.05,-.89)
            helix=7.74*ga(v-.765,.186)*(1-.79*near)*sm(down,.88,.32)
            lobe=7.2*ga(down-.59,.42)*ga(lateral+.09,.65)
            concha=2.9*ga(v-.443,.116)-2.48*ga(v-.153,.24)
            x=97.75+.511*y-1.73*down+helix+concha+lobe
            x+=3.29*near+2.41*ga(t-202,15)+1.24*ga(t-219,16)
            # Continue the lobe around the lower rim for a rounded outline
            # when viewed from the front or over the shoulder.
            x+=5.34*ga(down-.705,.221)*ga(lateral-.12,.54)
            x-=1.94*sm(down,.36,.89)*sm(lateral,-.12,.52)
            # Turn the last five rings into the skull. A flat skirt here
            # would leave a straight horizontal edge in a front projection.
            tuck=sm(v,.824,1)
            x-=tuck*(21.6+4.1*p+6*max(0,-q))
            t-=sm(v,.873,1)*q*(13+4*max(q,0))+1.4*near
            t-=2.38*sm(down,.29,.81)*sm(lateral,-.04,.58)
            t-=1.32*sm(down,-.59,-.94)
            d-=sm(v,.885,1)*y*.26
            return (s*x,d,t)
        cup.grid(76,30,pinna,'head',flip=s<0)
        for i,co in enumerate(cup.points):
            x,d,t=pix(co)
            cup.uv[i]=((d-748)/70,1-(t-177)/68)
        u,v=fields(256,256)
        pic=source(np.clip(u*70+748,754,806),np.clip(v*68+177,180,240))
        col=tint(color('e8a47c'),pic,soft(np.hypot((u-.49)*1.35,v-.48),.565,.401))
        col=tint(col,color('f8b08c'),soft(u,.32,.157)*.91)
        col=tint(col,color('b0573d'),bell(u-.395,.133)*bell(v-.467,.192)*.235)
        col=tint(col,color('ffa27c'),bell(u-.415,.28)*bell(v-.80,.14)*.27)
        col=tint(col,color('eaa477'),soft(v,.185,.08)*soft(pic[...,0],163,108))
        cup.out('Ear'+side(s),FACE,mat('Auricle',tex=tex('Auricle',col) if s==1 else None,light=.19),r)

def hairline(x,d,z):
    # Common pigments at the edge of the hair mesh and the underlying skin.
    # Blend through the parting before the front view crosses the hair clip.
    roots=source(282+.989*x-.143*(d-778)+.06*(z-278),z-.061*x+.012*(d-778)+.002*(278-z))
    side=source(np.clip(d,675,847),np.clip(z,74,271))
    # The small bow is separate geometry. Sample the unadorned temple
    # underneath it so that hiding the accessory exposes only the hair.
    clean=source(np.clip(283-.96*x,325,384),np.clip(z+.036*x,57,153))
    roots=tint(roots,clean,soft(-x,44,61)*soft(z,138,117))
    f=soft(abs(x),57,87)
    f=np.maximum(f,soft(-x,76,92))
    # Lift the sample over the brow and continue towards the ear.
    side=tint(side,source(np.clip(d+9,685,774),np.clip(z-13,80,150)),
              soft(z,106,127)*soft(z,164,143)*soft(d,724,702))
    # Denser hair under the clip and between the temples and the ears.
    band=soft(abs(x),57+.23*(z-104),80+.245*(z-104))*soft(z,182,146)*soft(d,759,715)
    hair=source(np.clip(d+30,717,783),np.clip(z-8,59,163))
    return tint(tint(roots,side,f),hair,band*.88)

def complexion():
    u,v=fields(1536,768)
    a=(u-.5)*tau
    z=31+274*v
    w,f,c,b=np.asarray([grad(PROFILE,t) for t in z[:,0]],dtype='f').T[:,:,None]
    x=np.sin(a)*w
    d=c-np.cos(a)*np.where(abs(a)<pi/2,c-f,b-c)
    d-=18*bell(x,14)*bell(z-194,11)+8*bell(x,22)*bell(z-226,24)
    sx=282+.989*x-.148*(d-778)+.059*(z-278)
    sy=z-.061*x-.7
    m=abs(x)
    mu=np.minimum(1,m/31)
    up=223.32+5.48*mu**2.19+.70*bell(x,3.6)
    lo=228.8+15.19*(1-mu**2.24)**.823
    mouth=soft(abs(z-231),27,10)*soft(m,43,30)
    sx=tint_number(sx,295.5+x,mouth)
    sy=tint_number(sy,z-.052*x+np.where(z>233,.15,-.45)*bell(z-232,16),mouth)
    lid,rim=eyes(m)
    eye_zone=soft(m,11,19)*soft(m,67,57)*soft(abs(z-169),26,8)
    sx=tint_number(sx,292.0+x*.986+np.where(x>0,-1.,1.),eye_zone)
    sy=tint_number(sy,z-.064*x+np.where(z<(lid+rim)*.5,-1.13,1.54),eye_zone)
    # Feather into unshadowed temple, ear and jaw tones outside the front patch.
    skin=tint(color('f4bb95'),color('d58960'),soft(z,223,292)*.52)
    skin=tint(skin,color('faab89'),bell(z-205,28)*.47)
    loedge=np.interp(z,[60,92,130,160,197,224,247,265,280,288],[259,241,221,210,203,210,223,237,254,276])
    hiedge=np.interp(z,[60,90,130,160,198,224,246,265,280,288],[307,328,348,365,369,363,349,338,318,294])
    alpha=soft(sx,loedge-2,loedge+7)*soft(sx,hiedge+2,hiedge-5)*soft(abs(a),1.53,1.01)*soft(z,287,279)
    p=source(sx,sy)
    warm=source(np.clip(d,673,740),np.clip(z,115,274))
    skin=tint(skin,warm,soft(d,748,719)*soft(d,674,692)*soft(z,158,179)*soft(z,272,245)*soft(abs(a),.7,1.28))
    side_d=774+(d-774)*.95
    side_skin=source(np.clip(side_d,681,750),np.clip(z,164,278))
    side_mask=soft(abs(a),.58,1.07)*soft(d,680,695)*soft(d,772,726)
    side_mask*=soft(z,167,190)*soft(z,289,273)
    skin=tint(skin,side_skin,side_mask)
    alpha*=1-.87*side_mask
    skin=tint(skin,p,alpha)
    arch=140.4+.017*(m-36)**2
    brow=bell(z-arch,3.92)*bell(m-38,15)*soft(abs(a),1.05,.58)
    skin=tint(skin,color('8a4a32'),brow*.205)
    # Follow the cheek in 3D on its way to the outer corner of the smile.
    # Stay outside the nostril, the eyelids and the vermilion border.
    cd=d-10.3*bell(m-45,24)*bell(z-204,25)
    # The profile's mouth ends at x=676. Fade out before that contour
    # reaches the front-facing cheeks, including on either side of a grin.
    edge=666+14*soft(z,200,225)
    cheek=source(np.clip(np.maximum(edge,cd),666,732),np.clip(z,175,264))
    side_light=soft(m,24+8*bell(z-231,16),48)*soft(cd,740,711)*soft(cd,edge-1,edge+10)
    side_light*=soft(z,174,190)*soft(z,266,234)*soft(abs(a),1.43,1.04)
    skin=tint(skin,cheek,side_light*.67)
    # Soft medial creases beside the upturned mouth and a continuous lower vermilion.
    face=soft(abs(a),1.24,.72)
    eye_fold=soft(m,14,24)*soft(m,60,50)*face
    skin=tint(skin,color('a15c43'),bell(z-lid+3.64,1.68)*eye_fold*.31)
    skin=tint(skin,color('94533d'),bell(z-173.6+.42*(m-56),1.97)*bell(m-55.8,5.1)*face*.34)
    skin=tint(skin,color('dc8368'),bell(z-rim-.32,1.26)*eye_fold*.24)
    skin=tint(skin,color('ffcfb3'),bell(z-rim-4.88,3.37)*eye_fold*.28)
    skin=tint(skin,color('bf7354'),bell(z-rim-8.3,2.04)*eye_fold*bell(m-38,13)*.22)
    nose=bell(z-201.93+.48*(m-11),1.42)*bell(m-11.34,3.61)
    skin=tint(skin,color('743a29'),nose*face*.49)
    fold=bell(m-30.7-(z-227)*.326+.009*(z-227)**2,3.09)*bell(z-225,16.2)
    skin=tint(skin,color('b7654a'),fold*face*.305)
    skin=tint(skin,color('ffdfbe'),bell(m-34.4-(z-227)*.28,2.28)*bell(z-227,12)*face*.23)
    skin=tint(skin,color('db6a60'),bell(z-lo-1.35,2.72)*soft(m,32,24)*face*.69)
    skin=tint(skin,color('ffd2ac'),bell(z-lo-1.98,.74)*bell(m-7.4,2.27)*face*.67)
    skin=tint(skin,color('bc6044'),bell(z-up+.56,1.54)*soft(m,33,27)*face*.28)
    skin=tint(skin,color('7b3325'),bell(m-30.6,2.76)*bell(z-228.8,2.45)*face*.57)
    skin=tint(skin,color('e6a27c'),soft(z,266,289)*.48)
    shade=soft(d,678,734)*soft(z,228,274)
    skin=tint(skin,color('ca865c'),shade*.55)
    skin=tint(skin,color('e7a579'),soft(z,280,298))
    # Continue the fine temple hairs onto the underlying scalp. They occupy a
    # narrow strip between the scalp shell, upper cheek and the root of the ear.
    temple=soft(abs(a),.45,.92)*soft(d,685+16*bell(z-163,22),716+8*bell(z-163,22))
    temple*=soft(z,243,214)*soft(z,47,84)
    behind=soft(d,785,808)*soft(z,195,222)*soft(z,282,266)
    forehead=soft(z,151,103)*soft(d,673,705)*soft(abs(a),.275,.75)
    scalp=source(np.clip(d,675,822),np.clip(z,74,271))
    warm_mask=soft(scalp[...,0]-scalp[...,1],1,32)
    skin=tint(skin,scalp,np.maximum(np.maximum(temple,behind),forehead)*soft(d,872,850)*warm_mask)
    # Back and front hairlines meet the shell in matching UV coordinates.
    rear=source(np.clip(1255-x*.98,1155,1355),np.clip(z,154,293))
    skin=tint(skin,rear,soft(abs(a),1.94,2.63)*soft(z,235,259)*soft(z,290,272)*soft(rear[...,0]-rear[...,1],0,26))
    roots=hairline(x,d,z)
    forehead=soft(abs(a),1.48,1.18)*soft(z,171,137)
    skin=tint(skin,roots,forehead*soft(roots[...,0]-roots[...,1],-1,17))
    # Warm bounce under the pinna and behind the mandible.
    earshade=bell(d-782,26)*bell(z-234,15)
    skin*=1-.20*earshade[...,None]
    mandible=bell(z-282+14*(m/51)**2,5.7)*soft(d,728,685)
    skin*=1-.14*mandible[...,None]
    return mat('Portrait',tex=tex('Rosewater',skin),light=.285,rough=.85)
def tint_number(a,b,f):return a+(b-a)*f
def assemble(r):
    make(r,complexion())
    ears(r)
