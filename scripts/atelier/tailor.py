"""Garments made on the neutral figure. No imported meshes or previous rigs."""
from core import *
from figure import loft,torso,arm,leg,knit
SLOTS=['top','bottom','outer','shoes','headwear']
TEMPLATES={}
def piece(r,id,label,slot,materials,hide,fabric=None):
    spec=dict(name=label,slot=slot,file=id+'.glb',fabric=materials[0][1].name,hideBase=hide)
    if fabric:spec['fabricParts']=fabric
    if slot=='outer':spec['hideSlots']=['top']
    TEMPLATES[id]=spec
    g='10  '+label
    objects=[]
    for i,(net,material) in enumerate(materials):
        o=net.out('Wear_'+id+'_'+str(i),g,material,r,False)
        o['garmentId']=id
        objects.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    if len(objects)>1:bpy.ops.object.join()
    objects[0].name='Wear_'+id
    objects[0].select_set(False)

def cotton(name,flowers):
    u,v=fields(1536,512)
    c=color('ffe4c2')*(.98+.012*np.sin(1037*u)+.012*np.cos(714*v)+.027*np.cos(83*u+5*v))[...,None]
    if flowers:
        y=v*237+4.7*np.sin(tau*7*u)+2.1*np.cos(tau*13*u)
        x=(u*978+1.5*np.sin(y*.054))
        row=np.floor((y+6)/38)
        dx=(x+row*18)%42.52-21.26
        dy=((y+6)%38-19.)*.94
        a=np.arctan2(dy,dx)+.39*row+.02*x
        rad=np.hypot(dx,dy)
        petal=np.maximum(0,np.cos(6*a+.15))
        strength=soft(rad,9.7,6.2)*soft(rad,1.6,2.9)*soft(petal,-.21,.46)
        strength+=soft(rad,1.9,1.3)*.85
        strength+=soft(np.hypot(abs(dx)-14,dy-3),1.95,.93)*.85
        strength+=soft(np.hypot(dx+4,dy+14),2,1.15)*.5
        c=tint(c,color('75838a'),np.minimum(1,strength*.90))
        if name=='Meadow':
            c*= (1-.083*bell(v-.947,.004)-.09*bell(v-.976,.004))[...,None]
        else:
            c*= (1-.21*soft(abs(u-.5),.002,.043)-.18*bell(v-.901,.011))[...,None]
    return mat(name,tex=tex(name,c),light=.15)
def skirt(r,flowers=True):
    b=Net()
    def skirtcurve(u,v):
        a=(u-.5)*tau
        w=109+17*v+47*v**2
        depth=92+17*v+32*v**2
        f=a*21+.41*sin(a*3)+.53*v
        fold=(sin(f)+.27*sin(f*2+.7)+.25*sin(a*11+1.6))*(4+4*v)
        t=486+v*(228+11*cos(a)-9*sin(a)**2)+2.45*cos(f)*v
        return (w+fold)*sin(a),763-(depth+fold)*cos(a),t
    def wt(p):
        x,d,t=p
        return between('hips','thigh'+side(x),sm(abs(x),8,116)*sm(t,567,726)*.54)
    b.grid(252,30,skirtcurve,wt)
    # Turned edge, separate from the legs and shorts.
    b.grid(252,2,lambda u,v:tuple(x+y*v for x,y in zip(skirtcurve(u,1),(-2*sin((u-.5)*tau),2*cos((u-.5)*tau),-1))),wt)
    fabric=cotton('Meadow',True) if flowers else knit('b17c79','Clay skirt')
    piece(r,'floral-skirt' if flowers else 'skirt','奶油碎花裙' if flowers else '百褶裙','bottom',[(b,fabric)],[])
def mirror(x):
    return 1-abs(np.mod(x,2)-1)
def wool():
    u,v=fields(1200,640)
    a=u*tau
    y=mirror(v*2.08)
    dx=mirror(14.35*u+.035*np.sin(4*pi*v))
    cable=source(200+45*dx,374+117*y)
    plain=source(1201+97*mirror(u*7),392+136*y)
    c=tint(cable,plain,soft(abs(a-pi),2.28,1.16))
    rib=source(163+73*mirror(12*u),583+22*mirror(v*10))
    c=tint(c,rib,soft(v,.87,.90))
    c*= (1+.025*np.cos(a*97)-.13*bell(v-.89,.012))[...,None]
    # Local contact shadows where the plackets, pockets and lace rest on the knit.
    edge=np.minimum(u,1-u)
    t=299+319*v
    w=np.interp(t,[k[0] for k in COAT],[k[1] for k in COAT])
    gap=4+8*soft(t,360,477)+37*soft(t,437,635)
    phi=edge*tau+(1-2*edge)*np.arcsin(gap/w)
    x=w*np.sin(phi)
    shadow=.26*bell(x-gap-26,7.2)*soft(phi,1.5,.8)
    shadow+=.2*soft(t,366,332)
    shadow+=.25*soft(phi,.51,.63)*soft(phi,1.37,1.27)*soft(t,493,507)*soft(t,595,578)
    c*=(1-shadow)[...,None]
    return mat('Cables',tex=tex('Cables',c),light=.14)
def edgeknit():
    u,v=fields(192,384)
    c=source(1198+32*u,403+75*mirror(v*2.2))
    c*= (1.07+.084*np.sin(tau*u*7)+.06*np.sin(tau*v*74)-.2*bell(u-.05,.066)-.24*bell(u-.955,.049))[...,None]
    return mat('Garter',tex=tex('Garter',c),light=.13)
def sleeve(net,s,big=0,end=568):
    table=[(310,92,778,4,15),(319,96,776,29+big,42+big),(351,113,776,47+big,62+big),
      (386,133,776,46+big,59+big),(420,146,777,46+big,57+big),
      (461,158,777,45+big,52+big),(502,176,774,46+big,51+big),(521,184,773,47+big,52+big),
      (534,188,772,41+big,47+big),(540,190,771,35+big,39+big),
      (552,195,767,36+big,39+big),(568,202,764,34+big,38+big)]
    def surf(u,v):
        t=310+(end-310)*v
        x,d,w,h=grad(table,t)
        a=(u-.5)*tau
        if t>=536:puff=1.1*sin(a*22)
        else:puff=1.48*sin(a*9+v*1.8)+sm(t,475,529)*2.3*cos(a*20)
        z=t+5*v-13*sin(a)*sm(t,446,530)
        if big:z+=2.5*sin((t-335)*pi/23)
        return s*(x+(w+puff)*sin(a)),d-(h+puff)*cos(a),z
    net.grid(72,48,surf,arm,flip=s<0,caps=True)
def sleeve_tex():
    u,v=fields(600,512)
    c=source(203+39*mirror(6.05*u),377+117*mirror(2.23*v))
    rib=source(162+72*mirror(3*u),582+21*mirror(8*v))
    c=tint(c,rib,soft(v,.86,.885))
    c*= (1-.18*bell(v-.879,.021)-.095*bell(v-.992,.011))[...,None]
    return mat('Cable sleeves',tex=tex('CableSleeves',c),light=.14)
COAT=[(292,59,58),(311,99,81),(331,116,94),(370,120,100),(429,117,105),(486,126,112),
        (554,137,120),(581,143,125),(600,142,126),(618,143,128)]
def cardi(u,v):
    a=u*tau
    t=293+v*319+cos(a)*6+(1-v)**5*(25*max(cos(a),0)**3+12*sin(a)**2)
    w,h=grad(COAT,293+319*v)
    gap=4+8*sm(t,360,477)+37*sm(t,437,635)
    a=a+(1-2*u)*math.asin(gap/w)
    puff=1.23*sin(17*a+.58*v)+.59*sin(a*12+v*4)
    if v>.896:puff+=.97*sin(a*112)
    return ((w+puff)*sin(a),768-(h+puff)*cos(a),t)
def collar_textile():
    u,v=fields(768,96)
    x=(u*24+.58)%1-.5
    y=v-.47
    a=np.arctan2(y,x*1.5)
    r=np.hypot(y,x*1.5)
    petals=soft(np.cos(a*6),.12,.92)*soft(r,.35,.22)*soft(r,.054,.12)
    pic=tint(color('fce3bf'),color('879397'),petals*.93)
    dots=soft(np.hypot(((u*144)%1-.5)*.37,v-.86),.072,.036)
    pic*= (1-.46*dots-.13*bell(v-.928,.023)-.18*bell(v,.067))[...,None]
    return mat('Lace',tex=tex('Lace',pic),light=.15)

def cardigan(r):
    panel,arms,trim,collar,buttons,holes,lining,pocket=map(lambda _:Net(),range(8))
    panel.grid(180,48,cardi,torso)
    loft(lining,[(304,0,775,50,51),(330,0,774,83,72),(400,0,771,96,83),(485,0,767,105,88),
          (504,0,766,103,84)],torso,n=72,m=22)
    for s in (-1,1):
        sleeve(arms,s)
        def edge(u,v):
            x,d,t=cardi(0,v)
            w,h=grad(COAT,293+319*v)
            loc=x-3+u*29
            y=768-h*sqrt(max(0,1-(loc/w)**2))
            return s*loc,y-2.1-5*sin(u*pi)**.48,t
        trim.grid(14,52,edge,torso,flip=s<0)
        def bag(u,v):
            a=.585+u*.69+.031*sin(v*pi)
            t=499+v*(75+5*cos(a))-5*cos(u*tau)-4*v**3*cos(u*tau)
            w,h=grad(COAT,t)
            q=2.4+sin(u*pi)**.43*(10.8+sm(v,.22,.17)*3.5-10.3*sm(v,.74,1))
            return s*(w+q)*sin(a),768-(h+q)*cos(a),t
        pocket.grid(28,21,bag,torso,flip=s<0)
        for z in (362,439,525):
            x,d,t=edge(.50,(z-314)/304)
            if s==1:
                buttons.ball((x,d-5,t),(13.5,4.4,13.4),torso,28,16)
                buttons.path([(x+11.3*sin(i*tau/30),d-8.4,t+11.3*cos(i*tau/30),1.35) for i in range(31)],torso,6,36)
                for i in (-1,1):
                    for j in (-1,1):holes.ball((x+i*3,d-9.1,t+j*3),(1.4,1,1.4),torso,9,6)
            else:
                holes.ball((x,d-1.8,t),(1.53,1.23,7.6),torso,12,8,.1)
    def lace(u,v):
        a=.019+u*(tau-.038)
        extent=v*(37+3.8*cos(24*a)+1.1*sin(a*112))
        t=285+21*max(0,cos(a))**2+v*(32+4*max(cos(a),0)**2+3.9*cos(24*a))
        return ((52+extent*1.33)*sin(a),774-(52+extent*(1.29+.23*max(0,cos(a))))*cos(a),t)
    collar.grid(264,10,lace,torso)
    u,v=fields(208,236)
    yarn=source(1182+66*u,438+84*v)
    cuff=source(164+70*u,584+21*mirror(v*6.9))
    yarn=tint(yarn,cuff,soft(v,.21,.16))
    yarn*=(1.09-.23*bell(v-.202,.031)-.13*bell(v, .033)-.20*bell(v-.986,.046)
           -.16*bell(u-.012,.03)-.16*bell(u-.987,.03))[...,None]
    pocket_mat=mat('Pocket',tex=tex('Patch',yarn))
    knitmat=wool()
    piece(r,'cardigan','麻花开衫与内搭','top',[(panel,knitmat),(arms,sleeve_tex()),(trim,edgeknit()),
           (collar,collar_textile()),(buttons,mat('Boxwood','ffddb1')),(holes,mat('Thread','64432a')),
          (lining,cotton('Muslin',True)),(pocket,pocket_mat)],
          ['Base_Top','Base_UpperArms','Base_ForeArms'],['Cable sleeves','Garter','Pocket'])

def shoes(r,mary):
    uppers,welt,sole,strap,tacks=Net(),Net(),Net(),Net(),Net()
    for s in (1,-1):
        bone='foot'+side(s)
        def shape(x,d,t,a,v):
            return x+s*3*sm(d,747,659),d,t
        loft(sole,[(965,66,743,44,80),(969,66,743,46,82),(980,66,743,46,82),(984,66,743,43,80)],
            bone,n=52,m=9,s=s,expo=.72,warp=shape)
        loft(welt,[(960,66,743,45,81),(965,66,743,46,82),(972,66,743,46.7,83),(975,66,743,46.5,82)],
            bone,n=52,m=8,s=s,expo=.74,warp=shape)
        loft(uppers,[(906 if mary else 890,66,782,36 if mary else 40,42 if mary else 45),(913,66,772,40,52),(923,66,758,42,66),
             (933,66,744,42,77),(944,66,743,44,81),(967,66,743,45,81.5)],bone,
             n=56,m=30,s=s,expo=.79,warp=shape)
        def arch(u,v):
            a=(u-.5)*pi
            return (s*(66+46*sin(a)),731+23*(v-.5)+24*abs(sin(a))**2,934-34*cos(a)-7*(v-.5))
        if mary:
            strap.grid(39,5,arch,bone,flip=s<0)
            for end in (0,1):
                welt.path([(*arch(j/20,end),1.9) for j in range(21)],bone,6,34)
            tacks.ball((s*111,756,931),(4.8,12.6,12.6),bone)
            strap.ball((s*115,756,931),(3.5,9.6,9.6),bone)
        else:
            for j in range(3):
                strap.path([(s*35,708+15*j,929-j*9,3.3),(s*46,703+15*j,921-j*9,3.3),
                            (s*66,702+15*j,917-j*9,3.3),(s*86,703+15*j,921-j*9,3.3),
                            (s*97,708+15*j,929-j*9,3.3)],bone,8,16,aspect=1.25)
            tacks.ball((s*109,785,932),(2,18,18),bone)
    leather=mat('Clover' if mary else 'Denim','ffe8ce' if mary else '6d88a2',rough=.54)
    trim=mat('Edge','fff3db')
    piece(r,'mary-jane' if mary else 'canvas-sneaker','奶油玛丽珍' if mary else '拼色帆布鞋','shoes',
          [(uppers,leather),(sole,mat('Honey sole','c59059')),(welt,trim),(strap,leather if mary else trim),(tacks,mat('Stud','f1cd9f'))],['Base_SockedFeet'])
def hats(r,sun):
    crown,edge,ribbon,accent=Net(),Net(),Net(),Net()
    def cap(u,v):
        a=tau*(u-.5)
        phi=.018+v*1.57
        rr=sin(phi)
        k=0 if sun else 1.37*sin(65*a)*v
        return (132+k)*sin(a)*rr,784-(140+k)*cos(a)*rr,142-(133 if sun else 145)*cos(phi)-19*max(cos(a),0)**2*v
    crown.grid(144,31,cap,'head')
    if sun:
        def brim(u,v):
            a=tau*(u-.5)
            return (130+64*v)*sin(a),784-(139+59*v)*cos(a),139-19*max(cos(a),0)**2+16*v+7*sin(4*a)*v**1.5
        edge.grid(128,16,brim,'head')
        ribbon.grid(104,7,lambda u,v:(cap(u,.889+.106*v)[0]*1.017,784+(cap(u,.889+.106*v)[1]-784)*1.017,cap(u,.889+.106*v)[2]),'head')
        for j in range(9):
            a=j*tau/9
            accent.ball((76+13*cos(a),655+8*cos(a),118+15*sin(a)),(10,4.1,4.3),'head',14,9,a)
        crown.ball((76,652,118),(9,6,9),'head')
    else:
        def rib(u,v):
            a=tau*(u-.5)
            x,d,t=cap(u,.842+.175*v)
            rr=1.042+.021*sin(pi*v)+.009*cos(a*72)
            return (x*rr,784+(d-784)*rr,t+4)
        edge.grid(192,10,rib,'head')
        accent.ball((0,785,-14),(23,24,21),'head')
        for j in range(30):
            a=tau*j/30
            accent.ball((18*sin(a),785+18*cos(a),-14+8*sin(a*7)),(8,8,9),'head',9,7)
    main=knit('eaca99' if sun else '6b849b','Straw' if sun else 'Blue knit',.16)
    materials=[(crown,main),(edge,main),(accent,mat('Ivory','ffefdc'))]
    if sun:materials.append((ribbon,mat('Ribbon','608ca3')))
    piece(r,'daisy-hat' if sun else 'knit-beanie','雏菊遮阳帽' if sun else '针织帽','headwear',materials,['Head_Bow'])

def optional(r):
    skirt(r,False)
    hats(r,False)
    shoes(r,False)
    for short in (False,True):
        tee=Net()
        loft(tee,[(300,0,775,56,56),(324,0,776,107,88),(356,0,774,120,94),
              (442,0,770,119,93),(494,0,767,125,108),(555,0,769,135,117)],
             torso,n=72,m=27,warp=lambda x,d,t,a,v:(x+1.9*sin(14*a),d+2*cos(a*13),t+4*cos(3*a)*v))
        hidden=['Base_Top','Base_UpperArms']
        if not short:hidden.append('Base_ForeArms')
        for s in (1,-1):sleeve(tee,s,0,458 if short else 560)
        neck=Net()
        loft(neck,[(294,0,775,57,57),(298,0,775,62,62),(306,0,775,65,64),(312,0,775,73,72)],torso,m=7)
        piece(r,'short-sleeve' if short else 'long-sleeve','桃色短袖' if short else '燕麦长袖','top',
          [(tee,mat('Peony','e18c72') if short else knit('efdcc0','Oat')),
           (neck,knit('f1debc','Oat trim'))],hidden)
    denim=Net()
    loft(denim,[(481,0,770,111,95),(496,0,773,115,99),(539,0,775,122,101),(593,0,776,126,103),
        (621,0,776,114,97),(648,0,776,80,79),(659,0,776,20,22)],'hips',m=25)
    for s in (1,-1):
        loft(denim,[(548,60,773,52,85),(599,60,773,63,95),(658,60,772,61,90),
             (722,62,767,57,71),(756,63,766,54,66),(786,64,773,56,61),
             (837,66,780,56,60),(855,66,782,55,55),(866,66,782,49,52),(875,66,782,50,52)],leg,m=34,s=s,
             warp=lambda x,d,t,a,v:(x+1.55*sin(10*a+v*5),d+2*sin(9*a+v*7),t+2.5*sin(5*a)))
    piece(r,'trousers','鼠尾草长裤','bottom',[(denim,knit('959c78','Sage',.035))],['Base_Shorts','Body_OriginalCalves'])
    down,zipper=Net(),Net()
    def jacket(u,v):
        a=u*tau
        t=v*315+297
        w,d=grad(COAT,t)
        puff=13.5+6.4*abs(sin(v*pi*7))**.6
        return (w+puff)*sin(a),770-(d+puff)*cos(a),t
    down.grid(96,84,jacket,torso,caps=True)
    zipper.path([(*jacket(0,i/84),3.8) for i in range(85)],torso,8,84)
    loft(down,[(276,0,777,66,61),(284,0,777,74,79),(303,0,775,86,88),(324,0,775,82,81)],torso,n=56,m=16)
    for s in (1,-1):sleeve(down,s,10.)
    piece(r,'puffer','绗缝棉外套','outer',[(down,mat('Dune','d2a985',rough=.51)),(zipper,mat('Ecru','fff2dd'))],
          ['Base_Top','Base_UpperArms','Base_ForeArms'])
