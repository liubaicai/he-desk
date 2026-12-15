"""Neutral fitting body. The first layer is a sleeveless vest and shorts."""
from core import *
BODY='04  身体与手足'
BASE='05  试穿打底层'
def torso(p):
    t=p[2]
    if t<372:return between('chest','neck',sm(t,334,296))
    return between('chest','spine',sm(t,372,449)) if t<449 else between('spine','hips',sm(t,449,548))
def arm(p):
    x,d,t=p
    k=side(x)
    if t<395:return between('collar'+k,'upper_arm'+k,sm(t,320,388))
    if t<524:return between('upper_arm'+k,'forearm'+k,sm(t,424,505))
    return between('forearm'+k,'hand'+k,sm(t,546,598))
def leg(p):
    x,d,t=p
    k=side(x)
    if t<679:return between('hips','thigh'+k,sm(t,554,669))
    if t<842:return between('thigh'+k,'shin'+k,sm(t,707,811))
    return between('shin'+k,'foot'+k,sm(t,874,924))
def loft(net,table,wt,n=44,m=36,s=1,warp=None,expo=1,caps=True):
    def shape(u,v):
        t=table[0][0]+v*(table[-1][0]-table[0][0])
        x,d,rx,ry=grad(table,t)
        a=(u-.5)*tau
        p=x*s+rx*sgn(sin(a),expo),d-ry*sgn(cos(a),expo),t
        return warp(*p,a,v) if warp else p
    return net.grid(n,m,shape,wt,caps=caps)
def knit(c,name,amount=.10):
    u,v=fields(256,256)
    q=1+amount*(np.cos((u*56+np.abs(np.sin(v*pi*21))*.25)*tau)*.64+.36*np.cos(v*42*tau))
    return mat(name,tex=tex(name,color(c)*q[...,None]),light=.115)
def run(r):
    neck=Net()
    # The portrait now continues into the neck. Keep the hidden overlap inside it.
    loft(neck,[(263,0,775,37,38),(284,0,775,41,43),(291,0,775,44,46.5),
         (297,0,775,47.2,48.7),(303,0,775,50,51),(311,0,775,57,58),(329,0,774,82,66),(346,0,774,70,54)],
         lambda p: between('neck','head',sm(p[2],294,256)) if p[2]<297 else torso(p),m=23)
    u,v=fields(192,128)
    skin=tint(color('e7a579'),color('ffca9e'),soft(v,.46,.83))
    neck.out('Neck',BODY,mat('Apricot',tex=tex('Apricot',skin),light=.17),r)
    vest=Net()
    loft(vest,[(301,0,775,54,55),(315,0,775,87,65),(335,0,775,107,76),(365,0,775,111,81),
        (424,0,770,101,80),(485,0,768,105,87),(537,0,771,105,79),(574,0,776,106,80)],torso,m=32)
    vest.out('Base_Top',BASE,knit('ffebd6','Cambric',.044),r)
    pants,calf,stocking,feet=Net(),Net(),Net(),Net()
    upper,lower,palms,nails=Net(),Net(),Net(),Net()
    loft(pants,[(500,0,771,109,88),(517,0,771,111,90),(576,0,775,116,91),
        (614,0,775,109,86),(633,0,775,90,71),(643,0,775,60,45),(648,0,775,14,20)],'hips',m=27)
    for s in (1,-1):
        k=side(s)
        loft(upper,[(317,95,776,9,13),(335,106,775,29,32),(365,118,774,39,43),(395,127,773,38,41),
             (438,144,778,34,37),(458,153,780,34,36),(471,159,780,32,35),(482,162,780,25,29)],arm,s=s,m=24,n=32)
        loft(lower,[(447,151,778,26,28),(466,157,780,33,35),(485,165,778,35,36),(508,178,774,34,35),
             (545,193,771,28,29),(566,201,766,25,27),(583,207,763,21,23)],arm,s=s,m=24,n=32)
        loft(palms,[(556,198,767,22,23),(573,205,766,24,27),(587,211,765,24,32),(605,216,765,22,33),(621,216,765,17,29),(628,211,766,9,24)],arm,n=28,m=18,s=s)
        for i,name in enumerate(('index','middle','ring','little')):
            y=743+14*i
            length=[32,37,34,25][i]
            x0=218-abs(i-1)*2
            path=[(s*x0,y,603,9),(s*(x0+3),y,618,8.7),(s*x0,y,616+length*.6,7.85),
                  (s*(x0-10),y+1,615+length*.88,6.9),(s*(x0-15),y+1,615+length,4),(s*(x0-18),y,614+length,.4)]
            def finger(p):
                return between('hand'+k,name+k,sm(p[2],604,622))
            palms.path(path,finger,12,15,aspect=.9)
            nails.ball((s*(x0-10),y,620+length*.9),(5.1,3.9,1.35),name+k,12,6,-s*.33)
        palms.path([(s*204,751,582,12),(s*194,747,592,11.3),(s*190,741,604,9.2),(s*189,738,615,8),
                    (s*191,739,620,6),(s*193,740,623,.5)],lambda p:between('hand'+k,'thumb'+k,sm(p[2],587,606)),12,16)
        nails.ball((s*190,731,614),(5,1.1,5.3),'thumb'+k,12,8,-s*.14)
        loft(pants,[(564,53,775,59,83),(607,56,774,58,87),(651,56,769,57,78),(675,57,766,56,72),
             (685,57,765,56,72),(688,57,765,53,70)],leg,n=36,m=22,s=s)
        loft(calf,[(596,55,773,49,68),(637,55,770,53,71),(682,56,765,52,67),(721,56,762,48,58),
             (744,58,761,46,52),(760,60,760,42,47),(779,64,766,40,43),(805,66,780,44,46),
             (827,66,783,43,45),(855,66,783,38,41),(880,66,781,33,35),(910,66,779,27,29)],leg,m=44,s=s,
             warp=lambda x,d,t,a,v:(x,d-3*ga(t-753,10)*max(0,cos(a))**5,t))
        loft(stocking,[(853,66,782,37,40),(857,66,782,42,45),(864,66,782,42,44),(875,66,782,37,40),(895,66,779,33,37),
            (902,66,778,35,39),(920,66,770,33,43),(940,66,763,33,43)],leg,n=104,m=26,s=s,
            warp=lambda x,d,t,a,v:(x+sin(a)*cos(26*a)*1.12,d-cos(a)*cos(26*a)*1.12,t+2.1*cos(22*a)*ga(t-853,9)))
        loft(feet,[(897,66,779,30,35),(918,66,763,34,48),(940,66,744,40,72),(959,66,741,40,74),
                (976,66,741,37,68),(981,66,741,25,52)],'foot'+k,s=s,n=44,m=20,expo=.84)
    flesh=mat('Nectar','fac196',light=.15)
    upper.out('Base_UpperArms',BODY,flesh,r)
    lower.out('Base_ForeArms',BODY,flesh,r)
    palms.out('Hands',BODY,flesh,r)
    nails.out('Nails',BODY,mat('Shell','ffd3b2'),r)
    pants.out('Base_Shorts',BASE,knit('e5d4c4','Jersey'),r)
    u,v=fields(256,256)
    c=tint(color('d18e65'),color('f8bd92'),soft(v,.21,.53))
    c=tint(c,color('f3ae83'),bell(v-.506,.046)*.51)
    calf.out('Body_OriginalCalves',BODY,mat('Knees',tex=tex('Knees',c),light=.135),r)
    sock=knit('ffeacd','Stocking')
    stocking.out('Body_Socks',BODY,sock,r)
    feet.out('Base_SockedFeet',BASE,sock,r)
