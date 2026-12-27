# from light to a picture: exposure, a film-like curve, a soft glow round what's bright, rain and snow falling, a little grain
import numpy as np,sys; from PIL import Image,ImageFilter,ImageDraw; from tone import agx; from lights import LIGHTS
def blur(a,r):
    fy=np.exp(-2*(np.pi*r*np.fft.fftfreq(a.shape[0]*2))**2)[:,None,None]; fx=np.exp(-2*(np.pi*r*np.fft.rfftfreq(a.shape[1]*2))**2)[None,:,None]
    p=np.concatenate([a,a[::-1]],0); p=np.concatenate([p,p[:,::-1]],1); return np.fft.irfft2(np.fft.rfft2(p,axes=(0,1))*fy*fx,s=p.shape[:2],axes=(0,1))[:a.shape[0],:a.shape[1]].astype('f4')
def falls(H,W,n,kind,seed):
    r=np.random.default_rng(seed); out=np.zeros((H,W),'f4')
    for far,cnt,ln,wd,a in kind:
        im=Image.new('L',(W*2,H*2)); d=ImageDraw.Draw(im)
        for _ in range(int(cnt*n)):
            x,y=r.uniform(-.05,1.05)*W*2,r.uniform(-.1,1)*H*2; k=r.uniform(.6,1.4); q=int(255*r.uniform(.35,1))
            if ln: d.line([x,y,x-ln*k*.13,y+ln*k],fill=q,width=wd)
            else: w=wd*k; d.ellipse([x-w,y-w,x+w,y+w*1.1],fill=q)
        out=np.maximum(out,np.asarray(im.filter(ImageFilter.GaussianBlur(far)).resize((W,H),Image.LANCZOS),'f4')/255*a)
    return out
def develop(n,W=1400,H=1120):
    k=LIGHTS[n]; a=np.load(n+'.npy').astype('f4')*k['exp']*np.array(k.get('wb',[1,1,1]),'f4'); h,w=a.shape[:2]; a=np.nan_to_num(np.minimum(a,60)); g=np.minimum(a,12); a=a*.93+.05*blur(g,w/90)+.02*blur(g,w/22)
    l=(a@np.array([.2126,.7152,.0722],'f4'))[...,None]; a=np.maximum(l+(a-l)*k.get('sat',1),0); p=agx(a); c=k.get('con',.3); p=p*(1-c)+c*p*p*(3-2*p)
    if n=='rain': f=falls(h,w,(w/1400)**2,[(1.2,1500,60,2,.10),(1.6,420,130,3,.13)],3)[...,None]; p=p+(np.array([.78,.82,.88])-p)*f
    if n=='snow': f=falls(h,w,(w/1400)**2,[(1.,3600,0,1.5,.5),(1.6,900,0,2.8,.6),(6,40,0,10,.34)],4)[...,None]; p=p+(np.array([.97,.98,1])-p)*f
    r=np.random.default_rng(1).normal(0,1,(h,w,1)); p=np.clip(p+r*k.get('grain',.004)*(1-p.mean(-1,keepdims=True)*.6),0,1); im=Image.fromarray((p*255+.5).astype('u1')); return im if (w,h)==(W,H) else im.resize((W,H),Image.LANCZOS)
if __name__=='__main__':
    for n in sys.argv[1:]: develop(n).save(f'lake-{n}.webp',quality=LIGHTS[n].get('q',82),method=6)
