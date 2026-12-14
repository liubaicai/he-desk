"""Hair shell, tapered locks, hair bands and gathered bow."""
from core import *
from portrait import front
HAIR='03  发型与发饰'
CAP=[(27,1,790,791,793),(30,31,758,789,825),(36,50,731,790,849),
    (53,78,696,785,875),(77,98,672,784,895),(106,115,660,785,911),
    (144,122,657,783,917),(162,120,661,782,916),
    (182,111,667,782,909),(202,105,670,782,901),
    (226,96,671,781,884),(243,85,687,779,867),
    (257,66,706,777,848),(270,50,727,776,829),(278,40,734,774,820)]
EDGE=[(-3.142,260),(-2.76,263),(-2.45,259),(-2.16,243),(-1.94,209),
    (-1.8,188),(-1.55,182),(-1.39,184),(-1.23,202),(-1.08,177),
    (-.94,152),(-.68,126),(-.30,104),(.045,87),(.23,72),(.45,95),(.79,134),
    (1.03,165),(1.21,200),(1.35,185),(1.56,179),(1.81,191),(1.97,220),
    (2.25,249),(2.52,261),(2.77,263),(3.142,260)]
def cap(u,v):
    a=(u-.5)*tau
    t=27+(grad(EDGE,a)[0]-27)*v
    w,f,c,b=grad(CAP,t)
    x=w*sin(a)
    if t>178:x+=sgn(sin(a),1)*sm(t,178,232)*5
    d=c-(c-f if cos(a)>0 else b-c)*cos(a)
    cut=ga(x-9,10)*ga(t-26,21)*6.4
    t+=cut
    k=sm(v,.66,1)
    # Roll the temple into the scalp continuously in front of and above the ear.
    blend=sm(abs(a),1.74,1.21)
    x*=1-(.046+.097*blend)*k
    d+=(front(x,t)-d-.65)*k*.91*sm(abs(a),1.45,1.1)
    d+=sm(abs(a),.72,1.27)*sm(v,.90,1)*3*blend-5*k*(1-blend)
    return (x,d,t)
def material():
    u,v=fields(1536,640)
    a=tau*(u-.5)
    edge=np.asarray([grad(EDGE,theta)[0] for theta in a[0]],dtype='f')
    t=27+v*(edge-27)
    W,F,C,B=[np.interp(t,[row[0] for row in CAP],[row[i] for row in CAP]) for i in range(1,5)]
    x=W*np.sin(a)
    d=C-np.where(abs(a)<pi/2,C-F,B-C)*np.cos(a)
    def clean(pic):
        ok=soft(pic[...,0]-pic[...,1],-2,22)*soft(pic[...,0],194,154)
        return tint(color('593723'),pic,ok)
    face=clean(source(280+.966*x-.15*(d-778)+.06*(t-278),t-.056*x+5.5))
    mirror=clean(source(290-.83*x, t*.93+4))
    face=tint(face,mirror,soft(x,-33,-51)*soft(t,163,119))
    sidepic=clean(source(783+(d-783)*.956,147+(t-147)*.937))
    back=clean(source(1256-x*.949,146+(t-146)*.937))
    c=tint(tint(face,sidepic,soft(abs(a),.62,1.27)),back,soft(abs(a),1.95,2.62))
    part=np.where(abs(a)<pi/2,x-11,x)
    stripe=np.sin(np.arctan2(part,t-33)*101+.087*t+.01*d)+.56*np.sin(x*3.5+d*1.8+.12*t)
    c*= (1+stripe*.043+.07*bell(t-109,28))[...,None]
    c=tint(c,color('d8946d'),soft(v,.79,1)*.6*soft(abs(a),1.54,1.03))
    return mat('Chestnut silk',tex=tex('Chestnut',c),light=.14,rough=.66)
def top(r):
    scalp=Net()
    scalp.grid(180,75,cap,'head',caps=False)
    scalp.out('Head_Hair',HAIR,material(),r)
    rng=np.random.default_rng(84)
    # Combed wisp tips follow the brow arc but stay in front of the forehead.
    pieces=[Net() for i in range(4)]
    for i,(start,end,z,w) in enumerate([(12,-72,144,3.7),(14,-53,134,2.7),(17,-38,130,1.7),
        (23,-19,132,1.55),(25,1,122,.83),(25,65,144,1.36),(31,80,160,2.3),(-25,-84,168,2.6)]):
        for j in range(5):
            pts=[]
            for k in range(15):
                v=k/14
                x=start+(end-start)*v**1.64+sin(pi*v)*(5 if i<5 else -2)+(j-2)*2.1
                t=62+(z-62)*(v**.86)+(j-2)*.7+6*sin(v*pi)
                d=front(x,t)-.36-(1.6 if i not in (6,7) else 3.5)*sin(v*pi)-1.9*(1-v)
                pts.append((x,d,t,(w*.49 if j==2 else .158)*(.035+sin(pi*v)**.75)))
            pieces[0 if j==2 else (i+j)%4].path(pts,'head',6,19,aspect=.57)
    for s in (-1,1):
        for j in range(23):
            y0=float(rng.uniform(764,843))
            x1=float(rng.uniform(57,98))
            if y0<801:
                d=746+.52*(y0-780)
                pts=[(s*84,d-21,130,1.05),(s*95,d-8,161,.59),(s*94,d+6,180,.38),
                     (s*89,d+8,190,.22),(s*87,d+3,205+(x1-80)*.34,.014)]
            else:
                pts=[(s*87,y0+1,167,3.),(s*93,y0+8,202,4.),(s*84,y0+13,231,1.7),(s*(x1-8),y0+9,254,.49),(s*(x1-2),y0+4,float(rng.uniform(257,270)),.018)]
            pieces[j%4].path(pts,'head',5,14)
        for j in range(20):
            h=j/19
            d=813+32*h
            k=6*sin(j*2.4)
            pts=[(s*92,d,191,.67),(s*(94-7*h),d+15,212,.58),(s*(83-5*h),d+14,235+k,.48),
                 (s*(69-8*h),d+8,250+k,.39),(s*(65-8*h),d+4+k,261+k,.18),
                 (s*(72-4*h),d+8+k,267+float(rng.uniform(-7,5)),.013)]
            pieces[j%4].path(pts,'head',4,15)
        for j in range(32):
            h=(j+.1)/32
            a=s*(.76+.62*h)
            x,d,t=cap(.5+a/tau,1.)
            curve=[]
            for v in (.57,.67,.78,.88,.94):
                u,y,z=cap(.5+(a*.9+a*v*.1)/tau,v)
                curve.append((u+.32*s,y-.44,z,.3))
            k=sin(j*3.79)
            curve.extend([(x+s*.9,d-.4,t,.21),(x+s*2,d+3,t+4+2*k,.14),
                          (x+s*2,d+5+k,t+8+3*k,.012)])
            pieces[j%4].path(curve,'head',4,12)
    # Float fine tapered lock tips over the parting, temples and hairline.
    for s in (-1,1):
        for j in range(58):
            a=(.045+(j+float(rng.uniform(-.55,.55)))/59*1.255)*s
            start=float(rng.uniform(.18,.68))
            weight=float(rng.uniform(.067,.208))
            pts=[]
            for k in range(13):
                v=k/12
                alpha=a*(.72+.31*v)+.055*sin(v*pi)+.05*(1-v)
                x,d,z=cap(.5+alpha/tau,start+(1-start)*v)
                x+=s*(.77*v-.09)
                pts.append((x,d-.29*sin(v*pi),z,.015+weight*sin(v*pi*.69)))
            x,d,z,_=pts[-1]
            length=float(rng.uniform(3,11))*sm(abs(a),1.4,.96)+1.8
            for k in (1,2,3):
                xx=x+s*k*(1.34 if abs(x)<85 else .09)
                t=z+k*length/3
                y=front(xx,t)-1 if abs(xx)<86 else d+.43*k
                pts.append((xx,d+(y-d)*k/3,t,weight*(1-k/3)+.017))
            pieces[j%4].path(pts,'head',4,16)
    for i,obj in enumerate(pieces):
        obj.out('Fringe'+str(i),HAIR,mat('Bangs'+str(i),['794930','905837','553622','925d3b'][i]),r)
def tails(r):
    bundles=[Net() for i in range(6)]
    tie=Net()
    rng=np.random.default_rng(420)
    for s in (-1,1):
        bone='curl'+side(s)
        for i in range(94):
            a=tau*(i*.61803%1)
            depth=sin(a)
            lateral=cos(a)
            strand=i>=17
            boost=float(rng.uniform(1.21,1.81)) if strand else 1
            h=float(rng.uniform(-6,6))
            b=float(rng.uniform(-2,2))
            w=float(rng.uniform(.19,.54)) if strand else float(rng.uniform(5,8))
            if i==0:w=15;depth=lateral=0
            y=depth*boost
            q=lateral*boost
            path=[(75,829,190,.18),(95,856,198,.46),
                  (108+q,865+y*10,205+q*8,.77),(134+q*7,875+y*18,214+q*11,1.03),
                  (148+q*14,871+y*15,235+q*8,1.19),(143+q*14,858+y*19,254+q*2,.93),
                  (129+q*3,847+y*18,264-q*6+h*.72,.57),(111-q*4,840+y*12,261-q*6+h,.27),
                  (105-q*5,835+y*7,241-q*5+h,.005)]
            if i%4==1:
                path=path[:3]+[(123+q*10,866+y*13,222,1.2),(115+q*14,861+y*13,243,.93),(125+q*11,851+y*16,257+h,.44),(140+q*6,855+y*10,259+h,.01)]
            if i%6==2:
                path=path[:3]+[(135,881+y*11,211+q*9,.63),(154,884+y*12,207+q*10,.29),(166+q*4,888+y*8,195+h,.006)]
                w=min(3.5,w)
            if i in (7,11,14,15):
                path=path[:3]+[(120,863+y*11,220,1.15),(133,862+y*13,241,1.18),(132,846+y*11,256,1.03),(115,835+y*9,260,.12)]
                w=10.
            if i>74:
                path=path[:3]+[(138+q*4,870+y*22,213+q*7,.99),(153+q*8,862+y*21,228+q*5,.85),
                               (158+q*7,850+y*15,247+h,.56),(155+q*7,849+y*10,261+h,.34),
                               (145+q*7,849+y*8,270+h,.019)]
            if i%4==1 and i<17:w=min(w,4.5)
            bundles[i%6].path([(s*(x+b),d,t,w*rad) for x,d,t,rad in path],bone,6 if strand else 12,24 if strand else 34)
        for j in range(4):
            def band(u,v):
                a=u*tau
                b=v*tau
                rr=11.8+2.35*cos(b)
                offset=(j-1.5)*2.4+2.45*sin(b)
                return (s*(96+.72*offset-.69*rr*cos(a)),854+.69*offset+.72*rr*cos(a),198+rr*sin(a))
            tie.grid(30,8,band,'head',flip=s<0)
    u,v=fields(256,256)
    for i,o in enumerate(bundles):
        grain=u+.015*np.cos(v*8+i)
        shine=1.09+.19*np.sin(17*v+i*.36)+.162*np.cos(grain*94)+.128*np.sin(grain*201)+.087*np.sin(grain*307)
        highlight=color(['533427','5e3928','774932','492d21','66412d','825134'][i])*shine[...,None]
        o.out('Curl_'+str(i),HAIR,mat('Curl'+str(i),tex=tex('Swirl'+str(i),highlight),light=.12),r)
    tie.out('Elastics',HAIR,mat('Caramel ribbon','deb082'),r)
def pin(r):
    bow=Net()
    for s in (-1,1):
        def loop(u,v):
            a=u*tau
            h=4+14*sin(pi*.72*v)**.8
            rad=7+7*sin(pi*v*.92)
            if v>.77:
                h*=sqrt(max(.00003,1-((v-.77)/.23)**2))
            w=s*(2+32*v)
            z=h*cos(a)
            d=sin(a)*rad*(.34+.34*sin(v*pi))+.33*cos(12*cos(a))
            return (-82+w*.79+z*.53,701-w*.485+z*.015+d,95-w*.53+z*.85)
        bow.grid(52,22,loop,'head',flip=s<0,caps=True)
    bow.ball((-82,698,98),(8.6,11,10.2),'head',28,16,-.6,.78)
    u,v=fields(192,192)
    col=color('ffe5bd')*(.95+.036*np.sin(tau*10*np.cos(u*tau))+.02*np.sin(tau*38*v))[...,None]
    bow.out('Head_Bow',HAIR,mat('Buttercream',tex=tex('Knot',col),light=.15),r)
def run(r):
    top(r)
    tails(r)
    pin(r)
