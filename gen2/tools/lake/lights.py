# the eight lights: each sky, each scene, and how it's developed
LIGHTS={
'dawn':dict(sky='el=1.6 az=128 cover=.30 base=4200 thick=700 size=6000 dens=.010 cirrus=.7 mie=1.4 ox=21000 oy=9000',el=1.6,az=128,beta=.030,blue=[.80,.90,1.18],mist=1.0,mh=24.,soft=1.5,wind=.16,calm=.05,exp=3.0,con=.45,sat=1.02,wb=[.95,.98,1.16]),
'day':dict(sky='el=36 az=-68 cover=.50 cirrus=.35 base=1900 thick=1700 size=8000 ox=14000 oy=3000 mie=.6',el=36,az=-68,beta=.020,exp=1.22,con=.5,sat=1.1,wb=[1.02,1,.97]),
'cloud':dict(sky='el=38 az=-50 cover=.90 flat=.60 base=2300 thick=1000 size=7000 dens=.022 ox=5000 oy=16000 mie=1.2 under=.8',el=38,az=-50,beta=.05,sunk=.35,soft=9.,exp=.95,sat=.9),
'rain':dict(sky='el=26 az=-40 cover=.93 flat=.55 base=1500 thick=1300 size=5200 dens=.030 ox=3000 oy=2000 mie=1.5 under=.42',el=26,az=-40,beta=.12,hazy=.9,sunk=.02,soft=20.,rain=1,wind=.5,calm=.6,gloss=.07,grain=.009,q=88,exp=1.5,con=.45,sat=.9,wb=[.97,1,1.04]),
'sunset':dict(sky='el=-.2 az=-19 cover=.40 base=3600 thick=900 size=7000 dens=.009 cirrus=.8 mie=1.5 ox=97000 oy=61000',el=.4,az=-19,beta=.022,hazy=.24,soft=2.,sunk=.3,wind=.2,exp=3.9,con=.35,sat=1.12,wb=[1.0,.97,1.08]),
'night':dict(sky='el=23 az=9 E=.05 cover=.30 cirrus=.30 stars=.05 disc=.05 base=2500 thick=700 size=6000 mie=.8 ox=2000 oy=7000 dens=.012',el=23,az=9,beta=.022,grain=.008,q=88,exp=72,con=.2,sat=.72,wb=[.80,.95,1.28],wind=.26),
'snow':dict(sky='el=16 az=-55 cover=1.0 flat=.78 base=2300 thick=900 size=9000 dens=.020 ox=30000 oy=1000 mie=2 under=.75',el=16,az=-55,beta=.075,winter=1.,snow=300,sunk=.3,soft=14.,exp=2.1,con=.4,sat=.85,wb=[1.0,.985,1.03]),
'fog':dict(sky='el=15 az=6 cover=0 cirrus=.45 mie=2.5 fog=.30 fogl=.55 ox=41000 oy=3000',el=15,az=6,beta=.05,mist=1.5,mh=200.,blue=[1,1,1],even=.75,noglint=1,sunk=.03,soft=7.,wind=.12,calm=.04,gloss=.06,grain=.011,q=90,exp=1.0,con=.4,sat=.75),
}
if __name__=='__main__':
    import os,sys,json,subprocess as sp
    n,size,spp,th=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]); k=dict(LIGHTS[n]); big=['w=3000','h=1875'] if size>.8 else []; print(sp.run(['./sky',n+'.f',*k.pop('sky').split(),*big],capture_output=True,text=True).stdout.strip())
    k.update(**(dict(sw=3000,sh=1875) if big else {}),sky=n+'.f',out=f'{os.getcwd()}/{n}.exr',size=size,spp=spp,threads=th); r=sp.run([os.environ.get('BLENDER_PYTHON','python3'),'scene.py','--',json.dumps(k)],capture_output=True,text=True); print(n,[l for l in (r.stdout+r.stderr).split('\n') if 'rror' in l or 'done' in l][-3:],flush=True)
