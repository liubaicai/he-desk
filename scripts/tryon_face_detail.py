"""Face landmarks in 1536x1024 turnaround source coordinates (x, down-y, profile-depth)."""
import math
EYES={'Blink_R':(244.,168.),'Blink_L':(322.,168.)}
MOUTH=(283.,225.)
def gauss(x,y,mx,my,w,h):return math.exp(-((x-mx)/w)**2-((y-my)/h)**2)
def edge(a,b,x):
    t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def sculpt(x,y,q):
    """Reference-fitted cheeks, eyelid folds, subtle nose alae/lips and oral recess."""
    towards=max(0,q)
    g=lambda X,Y,W,H:gauss(x,y,X,Y,W,H)
    nose=14*g(283,191,16,13)+4*g(283,177,10,22)+3*(g(272,198,8,6)+g(294,198,8,6))
    cheeks=6.2*(g(228,216,29,22)+g(338,216,29,22))
    sockets=sum(5.2*g(cx,cy-1,23,12) for cx,cy in EYES.values())
    lids=sum(1.5*g(cx,cy+8,20,4.5) for cx,cy in EYES.values())
    lips=3.3*g(283,214,27,5)+3.3*g(283,237,24,5)
    opening=8*g(283,225,25,8)
    chin=4.5*g(283,257,34,13)
    return (sockets+opening-cheeks-lids-lips-chin-nose)*towards

def morph_delta(name,x,y,d):
    # The back of the cranium, ears and hair never receive expression offsets.
    face=(1-edge(722,770,d))*edge(105,133,y)*(1-edge(273,286,y))
    if name in EYES:
        cx,cy=EYES[name];dx=x-cx
        curve=cy+1.8*(dx/23)**2
        ey=gauss(x,y,cx,cy,24,15)*face
        f=max(0,min(1,1-((abs(dx)-12)/16))) if abs(dx)>12 else 1
        return (0,-(y-curve)*.96*ey*(.75+.25*f),-.9*ey)
    cx,cy=MOUTH; dx=x-cx
    if name=='SoftSmile':
        win=gauss(x,y,cx,cy,42,19)*face
        m=max(0,min(1,(y-217)/17))
        ydelta=-(y-cy+2)*.82*win + 1.5*m*win
        corners=gauss(x,y,253,223,13,10)+gauss(x,y,313,223,13,10)
        return (-dx*.045*win,ydelta-1.8*corners*face,2.0*win)
    if name=='CheekLift':
        cheek=(gauss(x,y,228,211,30,25)+gauss(x,y,338,211,29,25))*face
        smilecorner=(gauss(x,y,253,221,12,10)+gauss(x,y,313,221,12,9))*face
        return ((x-cx)*.027*cheek,-3.9*cheek-2.6*smilecorner,-2.4*cheek)
    return (0,0,0)
