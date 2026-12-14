"""One sculpted head, with open edge loops for lids and mouth."""
from core import *
FACE='02  头部与表情'
PROFILE=[
(32,.1,790,791,792),(36,28,753,789,823),(52,66,708,788,864),
(77,94,681,788,891),(110,108,666,785,904),(140,111,664,783,908),
(160,106,667,782,905),(174,101,670,782,901),(192,96,670,779,892),
(211,93,665,772,875),(228,87,663,764,859),(242,79,666,757,842),
(255,69,666,747,823),(268,55,664,736,802),(276,43,666,725,781),
(282,31,675,713,754),(286,16,692,707,729),(287,.1,706,707,708)]
def eyes(x):
    u=(abs(x)-37.5)/19.5
    a=max(0.,1-u*u)
    t=171.4+1.65*u
    return t-10.9*a**.75,t+2.3*a**.73
def lips(x):
    u=min(1.,abs(x)/31)
    return 224+5.1*u**2.6+.9*ga(x,3.6),229.1+13.2*(1-u**2)**1.24
def closed_lid(x):
    a,b=eyes(x)
    return a*.4+b*.6+4.1*max(0,1-((abs(x)-37.5)/19.5)**2)
def relief(x,t):
    x=abs(x)
    f=0
    f-=4.9*ga(x-38,27)*ga(t-143,11)
    f+=6.2*ga(x-39,22)*ga(t-164,14)
    f-=6.5*ga(x-48,27)*ga(t-202,23)
    f-=3.2*ga(x-38,21)*ga(t-183,6.5)
    f-=6.1*ga(x,10)*ga(t-176,23)
    f-=16.1*ga(x,13.4)*ga(t-193.8,11.6)
    f-=7.7*ga(x-14,6.3)*ga(t-199,6.3)
    f-=3.7*ga(x,4.3)*ga(t-202,5.5)
    f+=3.8*ga(x-9,4.1)*ga(t-203,2.5)
    f-=3.1*ga(x,15)*ga(t-211,7.8)
    f+=1.0*ga(x,3.2)*ga(t-211,5.5)
    f+=3.6*ga(x-26-(t-213)*.44,4)*ga(t-219,13)
    f-=6.1*ga(x,23)*ga(t-222,18)
    f+=4.7*ga(x-32,7)*ga(t-230,7)
    a,b=lips(x)
    f-=5.8*ga(t-a+4.65,7.8)*ga(x,23)
    f-=6.8*ga(t-b-3.4,7.1)*ga(x,22)
    f+=2.0*(ga(t-a,1.9)+ga(t-b,1.95))*ga(x,24)
    f+=.8*ga(t-253,4.8)*ga(x,18)
    a,b=eyes(x)
    f-=2.3*ga(t-a,3.2)*ga(x-37,21)
    f-=2.0*ga(t-b,3.2)*ga(x-37,22)
    return f
def front(x,t):
    w,f,c,b=grad(PROFILE,t)
    r=abs(x)/w
    return c-(c-f)*sqrt(max(0.,1-r*r))+relief(x,t)*sm(r,1,.73)
def make(r,paint=None):
    head=Net()
    yy=[32,33,34,35,36,38,40,43,46]+list(range(49,140,3))+list(range(140,284))+[284,285,286,286.6,287]
    rings=[]
    for j,z in enumerate(yy):
        row=[]
        w=grad(PROFILE,z)[0]
        span=min(w*.825,70)
        for i in range(301):
            a=(i-70) if i<=140 else None
            t=z
            if a!=None:
                x=a*span/70
                if 143<z<191:
                    l,h=eyes(x)
                    rate=sm(abs(x),11,18)*sm(abs(x),64,57)
                    t+=rate*np.interp(z,[143,161,174,191],[0,l-161,h-174,0])
                if 207<z<259:
                    l,h=lips(x)
                    t+=sm(abs(x),40,31)*np.interp(z,[207,224,242,259],[0,l-224,h-242,0])
                theta=math.asin(x/w)
                if span<70 and t!=z:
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
            d-=max(0,d-711)*.21*sm(t,220,270)
            # UV seam behind the occiput
            uv=((theta+pi)%tau/tau,(288-t)/257)
            if i==220:uv=(1.,uv[1])
            wt=between('head','jaw',.43*sm(t,230,274)*sm(d,760,690))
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
                if mid:return x,d-.18-2.6*extra,z
                # Round the rims before the surface recedes into the mouth.
                return x,d-.12+14.1*extra**.74,z
            patch.grid(39 if mid else 62,14,inner,'eye'+side(s) if mid else 'head',flip=s<0)
            if paint:
                eyes_mouth(patch,kind,s,mid,r)
            else:patch.out(kind+side(s),FACE,mat('Ivoire','f8ead8') if mid else mat('Bouche','622d25'),r)

def eyes_mouth(patch,kind,s,mid,r):
    u,v=fields(384,192)
    if mid:
        x=18+39*u
        l=171.4+1.65*(u*2-1)
        z=l-10.9*(4*u*(1-u))**.75*(1-v)+2.3*(4*u*(1-u))**.73*v
        dx=s*(x-35.5)+.96
        dy=z-169.9
        rho=np.hypot(dx,dy)
        ang=np.arctan2(dy,dx)
        iris=tint(color('291812'),color('845638'),soft(dy,-5,7)*(.79+.13*np.cos(45*ang+sin(1))+.08*np.sin(89*ang)))
        iris=tint(iris,color('21130f'),soft(rho,8.3,10.4))
        iris=tint(iris,color('170f0d'),soft(rho,7.5,6.5))
        white=tint(color('b57d63'),color('fbede0'),soft(u,.01,.38)*soft(u,.99,.61))
        eye=tint(white,iris,soft(rho,11.8,11.1))
        eye*= (.52+.49*soft(v,0,.37))[...,None]
        eye=tint(eye,color('a59b8c'),bell(dy+3.5,3.3)*bell(dx,8)*.22)
        eye=tint(eye,color('fffef1'),soft(np.hypot(dx-3.8,dy+1.9),1.65,.97))
        eye=tint(eye,color('ffefd6'),bell(dx+4.4,1.)*bell(dy-1.9,.9)*.76)
        eye=tint(eye,color('f4b798'),soft(v,.975,1.)*.6)
        for i,p in enumerate(patch.points):
            x,d,t=pix(p)
            a,b=eyes(x)
            patch.morphs.setdefault('Blink'+side(s),{})[i]=(x,d+3,closed_lid(x)+.005*(t-a))
        patch.out('Eye'+side(s),FACE,mat('Walnut'+side(s),tex=tex('Walnut'+side(s),eye),light=.21,rough=.31),r)
        lashes=Net()
        def trace(u):
            x=s*(18+u*39)
            a,b=eyes(x)
            return [x,front(x,a)-.65,a,.23+1.02*sin(pi*u)**.58]
        lashes.path([trace(i/26) for i in range(27)],'head',7,40,aspect=1.45)
        for j in range(6):
            x,d,t,w=trace(.70+.045*j)
            lashes.path([[x,d,t,.42],[x+1.2*s,d-2,t-.6,.32],[x+(2+j*.25)*s,d-3.6,t-1.6,.035]],'head',5,5)
        for i,p in enumerate(lashes.points):
            x,d,t=pix(p)
            a,b=eyes(x)
            lashes.morphs.setdefault('Blink'+side(s),{})[i]=(x,d-3.1,t+closed_lid(x)-a)
        lashes.out('Lash'+side(s),FACE,mat('Espresso','45231c'),r)
    else:
        inside=tint(color('551b17'),color('cb5340'),soft(v,.24,.88)*soft(abs(u-.5),.5,.22))
        inside=tint(inside,color('b14b3e'),soft(v,.14,.0)*.8)
        inside=tint(inside,color('e67262'),bell(u-.5,.23)*bell(v-.89,.22))
        def grin(o):
            for k,p in enumerate(o.points):
                x,d,t=pix(p)
                f=ga(x,32)*ga(t-242,16)
                o.morphs.setdefault('GentleSmile',{})[k]=(x*.987,d+f*.8,t-5.3*f)
        grin(patch)
        patch.out('Smile',FACE,mat('Inner lip',tex=tex('Inner',inside),light=.16),r)
        teeth=Net()
        for s in (-1,1):
            for i,(x,w,h) in enumerate([(4.5,4.46,4.2),(12.65,3.62,3.8),(19.24,2.9,3.12)]):
                t=lips(x)[0]
                teeth.ball((x*s,front(x,t)+4.1+i*.43,t+.35),(w,2.3,h+.51),'head',18,12,s*(i*.043),.61)
        teeth.out('Milk_Teeth',FACE,mat('Pearl','ffe0c2',light=.11),r)
        tongue=Net()
        def surface(u,v):
            x=(u*2-1)*21.
            l,h=lips(x)
            t=h-(1-v)*3.1*max(0,1-(x/21)**2)
            d=front(x,h)+.5+4.9*(1-v)+.38*ga(x,2.4)
            return x,d,t
        tongue.grid(34,7,surface,'head')
        grin(tongue)
        tongue.out('Tongue',FACE,mat('Peach','e47664',light=.16),r)

def ears(r):
    for s in (1,-1):
        cup=Net()
        def pinna(u,v):
            a=tau*u
            p,q=cos(a),sin(a)
            breadth=25+3*max(0,-q)
            y=p*v*breadth-4*v*q
            t=211+30.5*q*v
            depth=4.2*v+6.7*ga(v-.78,.15)+3*ga(v-.48,.11)-3*ga(v-.2,.16)-9*sm(v,.87,1)
            return (s*(94+y*.45+depth*.89),783+y*.89-depth*.45,t)
        cup.grid(56,24,pinna,'head',flip=s<0)
        for i,co in enumerate(cup.points):
            x,d,t=pix(co)
            cup.uv[i]=((d-748)/70,1-(t-177)/68)
        cup.ball((s*89,784,211),(9,22,29),'head',24,18,-s*.15,uv=lambda p:((pix(p)[1]-748)/70,1-(pix(p)[2]-177)/68))
        u,v=fields(256,256)
        pic=source(np.clip(u*70+748,756,806),np.clip(v*68+177,180,239))
        col=tint(color('e99771'),pic,soft(np.hypot((u-.48)*1.6,v-.46),.58,.35))
        cup.out('Ear'+side(s),FACE,mat('Auricle',tex=tex('Auricle',col) if s==1 else None,light=.19),r)

def complexion():
    u,v=fields(1536,768)
    a=(u-.5)*tau
    z=31+257*v
    w,f,c,b=np.asarray([grad(PROFILE,t) for t in z[:,0]],dtype='f').T[:,:,None]
    x=np.sin(a)*w
    d=c-np.cos(a)*np.where(abs(a)<pi/2,c-f,b-c)
    d-=18*bell(x,14)*bell(z-194,11)+8*bell(x,22)*bell(z-226,24)
    sx=282+.989*x-.148*(d-778)+.059*(z-278)
    sy=z-.061*x-.7
    m=abs(x)
    mu=np.minimum(1,m/31)
    up=224+5.1*mu**2.6+.9*bell(x,3.6)
    lo=229.1+13.2*(1-mu**2)**1.24
    mouth=soft(abs(z-231),26,10)*soft(m,45,30)
    sx=tint_number(sx,295.5+x,mouth)
    sy=tint_number(sy,z-.055*x+np.where(z>233,1.0,-1.15)*bell(z-232,16),mouth)
    base_eye=(m-37.5)/19.5
    lid=171.4+1.65*base_eye
    span=np.clip(1-base_eye**2,0,1)
    eyelow=lid+2.3*span**.73
    eyehigh=lid-10.9*span**.75
    eye_zone=soft(m,10,19)*soft(m,67,57)*soft(abs(z-169),26,8)
    sx=tint_number(sx,292.0+x*.986+np.where(x>0,-1.,1.),eye_zone)
    sy=tint_number(sy,z-.064*x+np.where(z<lid-4,-1.3,1.9),eye_zone)
    # Feather into unshadowed temple, ear and jaw tones outside the front patch.
    skin=tint(color('f4bb95'),color('d58960'),soft(z,223,292)*.52)
    skin=tint(skin,color('faab89'),bell(z-205,28)*.52)
    loedge=np.interp(z,[60,92,130,160,197,224,247,265,280,288],[259,241,221,210,203,210,223,237,254,276])
    hiedge=np.interp(z,[60,90,130,160,198,224,246,265,280,288],[307,328,348,365,369,363,349,338,318,294])
    alpha=soft(sx,loedge-2,loedge+7)*soft(sx,hiedge+2,hiedge-5)*soft(abs(a),1.53,1.01)*soft(z,287,279)
    p=source(sx,sy)
    warm=source(np.clip(d,673,740),np.clip(z,115,274))
    skin=tint(skin,warm,soft(d,748,719)*soft(d,674,692)*soft(z,158,179)*soft(z,272,245)*soft(abs(a),.7,1.28))
    skin=tint(skin,p,alpha)
    return mat('Portrait',tex=tex('Rosewater',skin),light=.25,rough=.85)
def tint_number(a,b,f):return a+(b-a)*f
def assemble(r):
    make(r,complexion())
    ears(r)
