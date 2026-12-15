"""Hair shell, tapered locks, hair bands and gathered bow."""
from core import *
from portrait import front, hairline
HAIR='03  发型与发饰'
CAP=[(27,.7,781,782,783),(31,27,744,783,824),(38,52,726,783,843),
     (51,76,703,782,863),(72,94,674,783,886),(100,111,659,783,904),
     (122,120,655,783,913),(149,123,656,783,916),(169,119,661,782,915),
     (186,111,667,781,911),(202,105,669,781,904),(227,96,674,781,884),
     (243,85,687,779,865),(257,66,706,777,848),(270,50,727,776,829)]
EDGE=[(-pi,262),(-2.72,265),(-2.44,261),(-2.14,245),(-1.94,218),
    (-1.76,190),(-1.51,177),(-1.36,185),(-1.245,193),(-1.12,173),
    (-.96,150),(-.77,123),(-.47,107),(-.18,96),(.03,88),(.23,70),
    (.42,85),(.65,104),(.78,119),(.92,135),(1.03,149),(1.16,171),
    (1.25,188),(1.335,186),(1.55,179),(1.66,181),(1.82,190),
    (1.93,212),(2.08,236),(2.35,254),(2.53,262),(2.77,264),(pi,262)]
def cap(u,v):
    a=(u-.5)*tau
    t=27+(grad(EDGE,a)[0]-27)*v
    w,f,c,b=grad(CAP,t)
    x=w*sin(a)
    d=c-(c-f if cos(a)>0 else b-c)*cos(a)
    d-=3.83*ga(t-41,9.35)*sm(d,764,731)
    x+=3.6*sm(t,173,230)*sgn(sin(a),1)
    part=ga(x-9,9.5)*ga(t-26,20)
    t+=6.35*part+1.78*ga(d-769,13.5)*sm(t,54,32)
    t-=1.4*ga(x+25,31)*ga(d-797,24)*sm(t,58,31)
    k=sm(v,.72,1)
    x*=1-(.045+.092*sm(abs(a),1.64,1.15))*k
    # Bury the rolled edge above each ear instead of exposing the dark
    # underside of the cap between the helix and the temple.
    x*=1-.114*ga(abs(a)-1.528,.254)*sm(v,.84,1.)
    d+=(front(x,t)-d+.65)*k*sm(abs(a),1.38,1.)
    d+=sm(abs(a),.79,1.26)*sm(v,.89,1)*1.9*sm(abs(a),1.7,1.26)-5*k*sm(abs(a),1.55,1.88)
    # Comb down behind each ear, then converge onto the elastic.
    c=sm(abs(a),1.57,2.09)*sm(abs(a),2.74,2.1)*ga(t-201,28)
    x+=sgn(sin(a),1)*c*6.8
    d+=c*6.5
    return x,d,t
def material(anchors):
    u,v=fields(1792,768)
    a=tau*(u-.5)
    # Sample the actual shell including its rolled edge so that the side part
    # does not stretch into a band when the temple curves behind the ear.
    def interp(grid):
        ys=np.linspace(0,1,len(grid))
        xs=np.linspace(0,1,len(grid[0]))
        cols=np.array([np.interp(u[0],xs,row) for row in grid],'f')
        return np.array([np.interp(v[:,0],ys,col) for col in cols.T],'f').T
    x,d,t=(interp(anchors[:,:,k]) for k in range(3))
    def hair(pic):
        ok=soft(pic[...,0]-pic[...,1],-3,17)*soft(pic[...,1],159,98)
        return tint(color('68412c'),pic,ok)
    fx=282+.989*x-.143*(d-778)+.06*(t-278)
    fy=t-.061*x+.012*(d-778)+.002*(278-t)
    face=hair(source(fx,fy+3.1))
    other=hair(source(289-.9*x,fy+2))
    face=tint(face,other,soft(x,-42,-53)*soft(t,155,118))
    # The same fixed atlas is visible at every viewing angle.
    sidepic=hair(source(781+(d-781)*.974,147+(t-147)*.962))
    back=hair(source(1254-x*.969,146+(t-146)*.963))
    c=tint(tint(face,sidepic,soft(abs(a),.43,1.11)),back,soft(abs(a),2.03,2.72))
    safe=soft(d,675,708)*soft(d,850,833)*soft(t,43,79)*soft(v,.46,.854)
    tip=soft(v,.52,.886)*soft(abs(a),1.46,1.04)
    c=tint(c,hairline(x,d,t),np.maximum(safe,tip))
    edge=source(np.clip(1255-x*.98,1155,1355),np.clip(t,154,274))
    c=tint(c,edge,soft(abs(a),1.84,2.51)*soft(t,221,260)*soft(edge[...,0]-edge[...,1],-1,23))
    # Delicate directional variation follows the combing, avoiding repeating stripes.
    flow=np.arctan2(x-13,t-28)*106+.047*t+.97*np.sin(.042*d)
    c*=(1+.032*np.sin(flow)+.025*np.sin(flow*2.37+.06*d)+.027*bell(t-100,30))[...,None]
    return mat('Chestnut silk',tex=tex('Chestnut',c),light=.153,rough=.72)
def top(r):
    from mathutils.bvhtree import BVHTree
    scalp=Net()
    rows=scalp.grid(224,84,cap,'head')
    nodes=np.array([[pix(scalp.points[k]) for k in row] for row in rows],'f')
    scalp.out('Head_Hair',HAIR,material(nodes),r)
    # Seat each strand on the actual curved shell, including where it
    # intersects the forehead, so it cannot appear cut off at the hairline.
    shell=BVHTree.FromPolygons(nodes.reshape(-1,3).tolist(),scalp.faces)
    def hair_depth(x,t):
        loc=shell.ray_cast((x,600,t),(0,1,0))[0]
        d=front(x,t)
        return min(loc.y,d) if loc is not None else d
    rng=np.random.default_rng(687)
    pieces=[Net() for _ in range(4)]
    # Separate tapered locks sweep away from the off-centre part. Each
    # hair root follows the scalp before the tip settles onto the forehead.
    fringe=[(11,-63,145,.94,3.0),(13,-51,131,.91,2.3),(17,-40,126,.78,1.2),
            (21,-23,128,.52,1.85),(24,-6,123,.31,1.62),
            (26,64,137,.305,1.9),(31,74,149,.39,1.6),(-27,-81,157,.72,1.6)]
    for i,(start,end,z,w,lift) in enumerate(fringe):
        for j in range(10):
            sidepart=i in [5,6]
            offset=(j-4.5)*1.09
            h=float(rng.uniform(-4.5,4.5))
            pts=[]
            for k in range(19):
                v=k/18
                x=start+(end-start)*v**(1.36 if sidepart else 1.71)
                x+=sin(pi*v)*(-6 if sidepart else 6)+offset*(.49+.74*v)
                t=58+(z+h-58)*v**.89+5*sin(v*pi)+offset*.33
                d=hair_depth(x,t)-.07-lift*sin(v*pi)**1.1-.24*cos(j*2.3)
                if i==4:d-=(3.98*ga(t-114,22)+2.63*ga(t-91,8))*sm(v,1,.74)
                rad=(w*.88 if j==4 else (.207 if j in [1,5,8] else .097))*(.018+sin(pi*v)**.83)
                pts.append((x,d,t,rad))
            pieces[(i+j)%4].path(pts,'head',5,22,aspect=.5)
    from portrait import PROFILE
    def scalp_x(y,t):
        w,f,c,b=grad(PROFILE,t)
        return w*sqrt(max(0,1-((y-c)/((c-f) if y<c else (b-c)))**2))
    # A soft S curve seen in profile, running down to the end of the brow.
    for j in range(20):
        h=j/19
        pts=[]
        for i,(d,t) in enumerate([(719,67),(712,84),(707,102),(707,119),(713,136),(725,150)]):
            y=d+12*(h-.5)+1.7*sin(j*.68)
            z=t+4*(h-.5)+1.5*sin(j*1.43)
            xx=scalp_x(y,z)+1.35+1.22*sin(i*.62)
            pts.append((xx,y,z,[.56,.49,.41,.29,.15,.013][i]*(.5 if j%6 else 1.22)))
        pieces[j%4].path(pts,'head',4,19)
    for s in (-1,1):
        # Fine locks between the long fringe and the short temple hairs.
        # Gradually bury their roots and taper the strands back into the skin.
        for j in range(42):
            h=(j+.5)/42
            pts=[]
            for k in range(21):
                v=k/20
                z=65+(78+18*h+4*sin(j*1.3))*v
                x=(29+19*h+2*sin(1.7*j))*(1-v)+(70+17*h)*v
                x+=6.8*sin(v*pi)+1.18*sin(2*pi*v+j*.345)
                d=hair_depth(s*x,z)-.15-1.27*sin(v*pi)**.8+.18*sin(j*.733)
                w=(.119 if j%9 else .257)*(.04+sin(v*pi)**.84)
                pts.append((s*x,d,z,w))
            pieces[j%4].path(pts,'head',4,22,aspect=.61)
        # Soft arc from the high temple around the sideburn. Taper the tips
        # individually. Their ends turn back towards the cheek in profile.
        for j in range(46):
            h=j/45
            z=float(rng.uniform(-7,6))
            k=3.1*sin(j*1.9)
            strands=[(694,90,.29),(710+k,120,.57),
                     (725+13*h,146+k,.63),(736+17*h,169+k,.54),
                     (746+20*h,184+z,.47),(745+21*h,202+z,.21),
                     (749+27*h,218+z,.018)]
            if j%3==0:
                strands=strands[:4]+[(749+12*h,183+z,.53),(763+5*h,194+z,.22),(774+5*h,201+z,.018)]
            size=.56 if j%8==1 else .265
            pieces[j%4].path([(s*(scalp_x(d,t)+1.05+.95*sin(j*2.75)),d,t,w*size) for d,t,w in strands],'head',4,19)
        # Wisps at the nape curve under the elastic instead of hanging straight.
        for j in range(44):
            u=float(rng.uniform(0,1))
            h=float(rng.uniform(-7,9))
            q=math.sin(j*7.47)
            pts=[(s*88,812+27*u,176,1.25),(s*(92-5*u),815+28*u,207,.92),
                 (s*(86-11*u),812+26*u,225+h*.45,.86),(s*(75-9*u),805+21*u,238+h,.74),
                 (s*(65-8*u),795+25*u,252+h,.41),(s*(63+4*q),795+26*u,264+h,.26),
                 (s*(68+6*q),802+23*u,269+h,.018)]
            pieces[j%4].path([(x,d+6,t,w*(.31 if j%3 else .61)) for x,d,t,w in pts],'head',5,17)
        for j in range(23):
            h=(j+float(rng.uniform(-.47,.47)))/22
            a=s*(.095+1.23*h)
            pts=[]
            weight=float(rng.uniform(.042,.09))
            for v in np.linspace(.48,1,13):
                x,d,t=cap(.5+(a*(.79+.21*v)+.06*(1-v))/tau,v)
                pts.append((x+s*.19,d-.27,t,weight))
            x,d,t,_=pts[-1]
            pts.extend([(x+1.9*s,d+1.4,t+3,.048),(x+3.7*s,d+3.4,t+5+3*h,.008)])
            pieces[j%4].path(pts,'head',4,15)
        # A few independent flyaways break up the outline at grazing angles.
        for j in range(34):
            a0=.94+1.61*(j/33)
            phase=1.36*sin(j*1.1)
            pts=[]
            for k in range(19):
                v=k/18
                a=s*(a0+(.045*sin(v*5+phase))+(2.18-a0)*sm(v,.23,1)*.87)
                x,d,t=cap(.5+a/tau,.06+.87*v)
                h=-.48+(.97+3.8*(j%6)/5)*sin(pi*v)**1.22+.53*cos(phase+12*v)
                pts.append((x+h*sin(a),d-h*cos(a),t-h*(1-v),(.05+.032*(j%3))*sin(pi*v)**.63))
            pieces[2+j%2].path(pts,'head',4,20)
    for i,o in enumerate(pieces):
        o.out('Fringe'+str(i),HAIR,mat('Bangs'+str(i),['945e3f','b4774e','663c27','77462f'][i],light=.17),r)
def tails(r):
    bundles=[Net() for i in range(6)]
    tie=Net()
    rng=np.random.default_rng(179)
    for s in (-1,1):
        bone='curl'+side(s)
        # Shape one continuous spiral in three dimensions. The outside
        # strands run a longer arc than the underside of each gathered curl.
        for i in range(92):
            a=i*2.39996323
            fine=i>=22
            shell=float(rng.uniform(.9,1.19)) if fine else .8
            y=sin(a)*shell
            q=cos(a)*shell
            dx=float(rng.uniform(-1.8,1.8))
            h=float(rng.uniform(-3.4,3.4))
            lift=1.5*sin(i*.753)+1.6*s
            w=float(rng.uniform(.12,.39)) if fine else float(rng.uniform(4.4,7.6))
            if i in (0,6,12,18):
                q=-.10
                y={0:-.57,6:-.19,12:.21,18:.54}[i]
                w=12.8
            root=[(76,824,193,.28),(96,855+4*y,199-3.8*q,.583),
                  (111+2.4*q,862+9*y,204-7.4*q,.73)]
            path=root+[(129+7*q,870+16*y,213-12*q,.98),
                  (140+13*q,874+23*y,225-9*q,1.09),
                  (144+16*q,874+26*y,239-1*q,1.14),
                  (142+15*q,870+26*y,252+8*q,1.04),
                  (134+9*q,862+22*y,262+14*q,.91),
                  (122+2*q,849+18*y,264+12*q+h*.45,.684),
                  (111-5*q,837+11*y,261+9*q+h*.53,.46),
                  (105-6*q,830+7*y,255+4*q+h,.30),
                  (104-5*q,828+5*y,248+h,.13),
                  (107-4*q,831+4*y,243+h,.008)]
            # Stagger the ends so the tips fan out under the tie. A smaller,
            # lighter curl lifts away from the main mass at the outer edge.
            if i in (4,8,15,19,26,33,46,52,59,65,69,74,79,84):
                path=root+[(125+6*q,861+12*y,216-6*q,.94),
                       (127+9*q,859+14*y,229-2*q,1.07),
                       (126+8*q,849+11*y,240+h*.4,.99),
                       (120+5*q,835+8*y,248+h,.68),
                       (111+q,826+6*y,250+h,.42),
                       (102+q,824+6*y,247+h,.19),
                       (98+q,824+6*y,239+h,.012)]
            elif i in (5,11,16,31,42,44,48,50,63,70,76):
                path=root+[(132+q*4,877+9*y,206-5*q,.82),
                       (144+q*5,886+10*y,205-4*q,.52),
                       (153+q*4,891+10*y,198-3*q,.22),
                       (155+q*4,891+7*y,191+h,.079),
                       (152+q*4,889+6*y,186+h,.008)]
                w=min(w,3.05)
            elif i in (1,7,17,23,24,36,53,57,67,68,73):
                path=root+[(133+5*q,879+5*y,213-5*q,.89),
                       (145+6*q,891+6*y,227-3*q,.95),
                       (147+7*q,893+6*y,244,.99),
                       (141+6*q,888+7*y,260+h,.83),
                       (130+5*q,877+7*y,273+h,.71),
                       (119+4*q,865+6*y,279+h,.42),
                       (107+4*q,849+6*y,272+h,.19),
                       (99+3*q,837+4*y,257+h,.08),
                       (102+3*q,836+4*y,248+h,.008)]
                if not fine:w=5.06
            elif i in (2,14,25,30,35,40,43,49,55,61,66,72,78,81):
                path=root+[(138+6*q,875+8*y,210-5*q,.96),
                       (157+7*q,890+9*y,221-4*q,.91),
                       (164+5*q,895+10*y,236+2*q,.85),
                       (161+6*q,894+8*y,252+4*q,.75),
                       (153+6*q,881+8*y,265+h,.53),
                       (140+5*q,867+6*y,276+h,.28),
                       (126+5*q,860+4*y,275+h,.085),
                       (116+6*q,848+4*y,269+h,.008)]
                if not fine:w=3.59
            elif i in (10,20,22,27,32,37,39,51,58,62,75,77,83):
                # Shorter locks skim the underside. Their points turn in
                # towards the cheek before the outer layer finishes curling.
                path=root+[(125+5*q,868+14*y,219,1.08),
                       (141+9*q,869+15*y,245+h,.94),
                       (139+7*q,860+11*y,262+h,.87),
                       (127+6*q,849+10*y,273+h,.67),
                       (114+5*q,839+8*y,275+h,.375),
                       (102+6*q,831+6*y,268+h,.124),
                       (97+5*q,828+6*y,260+h,.009)]
                if not fine:w=3.92
            elif i>76:
                path=root+[(135+4*q,872+17*y,207-4*q,.94),
                       (153+6*q,880+20*y,213+2*q,.88),
                       (164+6*q,881+20*y,225+4*q,.76),
                       (168+5*q,876+18*y,241+4*q,.63),
                       (163+5*q,865+15*y,257+h,.42),
                       (153+5*q,853+11*y,268+h,.23),
                       (139+6*q,841+9*y,270+h,.008)]
            strands=[]
            for k,(x,d,t,rad) in enumerate(path):
                f=k/(len(path)-1)
                wave=sin(pi*f)
                spread=sin(2.17*i+s)*sm(f,.56,.96)
                tip=sm(f,.76,1)
                d-=4.8*ga(t-214,7)*sm(d,869,894)
                d+=4.57*ga(t-254,13.75)*sm(d,859,889)
                inward=sm(x,121,106)*tip
                strands.append((s*(x+dx*sm(f,.07,.58)+2.72*spread-2.75*inward),d+3.4*spread,
                                t+lift*sm(f,.27,.77)+1.7*wave*sin(i*1.27+3*f)+inward*3.1,w*rad*(1-.56*tip)))
            bundles[i%6].path(strands,bone,4 if fine else 12,25 if fine else 42,aspect=.88 if fine else .98)
        # A soft trailing edge turns up towards the nape in the side view.
        for i in range(17):
            a=i/16
            r0=1.1 if i in (4,9) else .23+.124*sin(i*1.69)
            tail=[(94,855,199,1),(124,873,213,1.5),(145,886+10*a,235,1.48),
                  (147+8*a,891+9*a,253,1.24),(140+7*a,884+6*a,269,1.12),
                  (134+6*a,866+5*a,281+4*a,.89),(123+3*a,850+5*a,283+2*a,.69),
                  (111+3*a,837+4*a,277,.46),(101+4*a,830+6*a,267,.033)]
            bundles[(i+1)%6].path([(s*(x+2.8*cos(i)),d,t+2.1*sin(i*.97),w*r0) for x,d,t,w in tail],bone,5,28)
        for j in range(3):
            def band(u,v):
                a=u*tau
                b=v*tau
                rr=9.65+1.81*cos(b)
                offset=(j-1)*2.95+1.85*sin(b)
                return (s*(97+.79*offset-.61*rr*cos(a)),856+.61*offset+.79*rr*cos(a),199+rr*sin(a))
            tie.grid(36,9,band,'head',flip=s<0)
    u,v=fields(320,288)
    for i,o in enumerate(bundles):
        grain=u+.011*np.sin(v*6+i)+.0055*np.sin(11*v+u*12)
        fine=.119*np.cos(grain*98)+.126*np.sin(grain*221)+.085*np.sin(grain*412)
        body=.94+.122*np.sin(14*v+i*.416)+.105*np.cos(tau*grain*3)+fine
        body+=.45*bell(v-.302+.027*np.sin(7*u+i),.105)
        body+=.32*bell(v-.688+.037*np.sin(8*u+i*.4),.092)
        body*=1-.247*bell(v-.51,.093)-.08*bell(v-.12,.058)
        highlight=color(['593624','6f442c','745139','583321','66422f','754b32'][i])*body[...,None]
        o.out('Curl_'+str(i),HAIR,mat('Curl'+str(i),tex=tex('Swirl'+str(i),highlight),light=.147,rough=.66),r)
    twill=.87+.099*np.cos(v*tau)+.068*np.cos(u*71*tau)+.08*np.cos(u*tau*3+.4)
    tie.out('Elastics',HAIR,mat('Caramel ribbon',tex=tex('Twill',color('efbc85')*twill[...,None]),rough=.71),r)
def pin(r):
    bow=Net()
    for s in (-1,1):
        def loop(u,v):
            a=u*tau
            h=4+14.2*sin(pi*.72*v)**.8
            rad=7+7*sin(pi*v*.92)
            if v>.77:
                h*=sqrt(max(.00003,1-((v-.77)/.23)**2))
            w=s*(2+34*v)
            z=h*cos(a)
            d=sin(a)*rad*(.44+.34*sin(v*pi))+.42*cos(12*cos(a))
            # The upper lobe folds back towards the crown, leaving a small
            # cream outline above the fringe in profile.
            t=89-w*.6+z*.85
            fold=sm(t,85,58)
            return (-78+w*.78+z*.53,691.6-w*.528+z*.015+d+16.3*fold,t-10.04*fold)
        bow.grid(52,22,loop,'head',flip=s<0,caps=True)
    bow.ball((-78,685,90),(9,12,10.5),'head',28,16,-.6,.78)
    u,v=fields(192,192)
    col=color('ffe4bc')*(.94+.052*np.sin(tau*10*np.cos(u*tau))+.039*np.sin(tau*38*v)
                         -.21*bell(v,.20)+.046*bell(v-.84,.063))[...,None]
    bow.out('Head_Bow',HAIR,mat('Buttercream',tex=tex('Knot',col),light=.15),r)
def run(r):
    top(r)
    tails(r)
    pin(r)
