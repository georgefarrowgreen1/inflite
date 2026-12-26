import numpy as np
def agx(c): # a film-like curve: bright things lose their colour gently
    c=np.maximum(c,0); m=np.array([[.842,.0784,.0792],[.0423,.8786,.0791],[.0424,.0784,.8792]]); v=np.clip((np.log2(np.maximum(c@m.T,1e-10))+12.47393)/(12.47393+4.026069),0,1)
    x2=v*v;x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232
    l=(v@np.array([.2126,.7152,.0722]))[...,None]; v=l+(v-l)*1.32; v=np.clip(v,0,1)**1.08
    i=np.array([[1.1969,-.098,-.099],[-.0528,1.1519,-.0989],[-.053,-.098,1.151]]); return np.clip(v@i.T,0,1)
