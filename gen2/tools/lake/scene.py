import bpy,numpy as np,sys,math,json,time
from mathutils import Vector
A=json.loads(sys.argv[sys.argv.index('--')+1]); t0=time.time(); rg=np.random.default_rng(7)
N0=1024;X0,Y0,L=-7000.,-900.,14000.; raw=np.fromfile('range.f32','f4'); h0=raw[:N0*N0].reshape(N0,N0); sd0=raw[N0*N0:].reshape(N0,N0)
CAM=A.get('cam',[500,-280,7.5]);PAN=A.get('pan',-1.);FOV=62.
def samp(a,x,y):
    n=a.shape[0]; i=np.clip((x-X0)/L*n-.5,0,n-1.01);j=np.clip((y-Y0)/L*n-.5,0,n-1.01);I=i.astype(int);J=j.astype(int);u=i-I;v=j-J
    return a[J,I]*(1-u)*(1-v)+a[J,I+1]*u*(1-v)+a[J+1,I]*(1-u)*v+a[J+1,I+1]*u*v
def vn(n,cells,seed,o=4): # smooth noise over the map, -1..1
    r=np.random.default_rng(seed);out=np.zeros((n,n),'f4');a=.55
    for k in range(o):
        c=cells*2**k;g=r.uniform(-1,1,(c+3,c+3)).astype('f4');p=np.arange(n)/n*c;i=p.astype(int);f=p-i;w=[(1-f)**3/6,(3*f**3-6*f**2+4)/6,(-3*f**3+3*f**2+3*f+1)/6,f**3/6]
        t=sum(w[q][:,None]*g[i+q] for q in range(4) if True) if c+3>i.max()+3 else 0; t=sum(w[q][None]*t[:,i+q] for q in range(4)); out+=a*t*1.7;a*=.5
    return out
N=2048; g=(np.arange(N)+.5)/N*L; GX,GY=np.meshgrid(X0+g,Y0+g); h=samp(h0,GX,GY).astype('f4'); sd=samp(sd0,GX,GY)
rough=np.clip(sd/500,0,1); h+=rough*(vn(N,160,5,4)*9+vn(N,40,6,3)*14*np.clip(h/900,0,1)); near=np.clip(sd/140,0,1); h=np.where(sd<=0,np.minimum(h,-.4+sd*.12),np.maximum(h*(.35+.65*near)+vn(N,420,8,3)*1.3*np.clip(sd/20,0,1),.12+sd*.045))
gy,gx=np.gradient(h,L/N); slope=np.sqrt(gx**2+gy**2); n1=vn(N,30,11,5); n2=vn(N,220,12,3); n3=vn(N,9,13,4)
winter=A.get('winter',0)
# where the forest grows: below a wandering line, not on crags, thinning out near the top
line=820+n1*230-(gx*.3)*120; forest=np.clip((line-h)/160,0,1)*np.clip((1.15-slope)/.3,0,1)*np.clip((sd-5)/5,0,1)*np.clip(1.55+n3*1.5+n1*.5,.05,1)
def mix(a,b,f): return a+(np.array(b,'f4')-a)*f[...,None]
rock=np.array([.115,.108,.100])*(1+.30*n2[...,None]+.18*n1[...,None])+np.array([.02,.008,-.004])*n3[...,None]
col=mix(rock,[.16,.15,.138],np.clip((1.0-slope)/.35,0,1)*.65); grass=np.array([.046,.062,.020]); g2=np.clip((1.02-slope)/.3,0,1)*np.clip((1430+n1*300-h)/420,0,1); col=col+(grass*(1+.35*n2[...,None])-col)*g2[...,None]*.92
col=mix(col,[.020,.022,.011],np.clip(forest*1.4,0,1)*.9); col=mix(col,[.105,.098,.086],np.clip(1-sd/5,0,1)*(sd>-3)*.8)
sl=np.clip((h-(A.get('snow',1330)+n1*330+n2*120-gy*260))/330,0,1)*np.clip((1.30+n2*.35-slope)/.30,0,1); 
if winter: sl=np.maximum(sl,np.clip((1.45+n2*.3-slope)/.35,0,1)*np.clip((sd-1)/3,0,1)*.97)
col=mix(col,[.80,.83,.87],sl*sl*(3-2*sl)); col=np.clip(col,0,.9)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
az=np.arctan2(GX-CAM[0],GY-CAM[1]); dist=np.hypot(GX-CAM[0],GY-CAM[1]); seen=((np.abs(az-math.radians(PAN))<math.radians(FOV/2+7))|(dist<500))&(sd>-60)&(dist<12500)
q=seen[:-1,:-1]|seen[1:,1:]; J,I=np.nonzero(q); id=J*N+I; F=np.stack([id,id+1,id+N+1,id+N],1); u,inv=np.unique(F,return_inverse=True); inv=inv.reshape(-1,4)
def mesh(name,V,F,k,cols=None,smooth=True):
    m=bpy.data.meshes.new(name); m.vertices.add(len(V)); m.vertices.foreach_set('co',V.astype('f4').ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index',F.astype('i4').ravel()); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start',np.arange(0,F.size,k,dtype='i4'))
    if smooth: m.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    if cols is not None: a=m.attributes.new('tint','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.concatenate([cols,np.ones((len(cols),1))],1).astype('f4').ravel())
    m.update(); m.validate(); return m
ter=mesh('land',np.stack([GX.ravel()[u],GY.ravel()[u],h.ravel()[u]],1),inv,4,col.reshape(-1,3)[u])
# a conifer: a trunk, whorls of drooping boughs, each with sprays of needles
def tree(seed,fat=1.,bare=.10,dead=False,near=1.):
    r=np.random.default_rng(seed);V=[];T=[];C=[]
    def tri(P,c):
        k=sum(len(x) for x in V); V.append(P.reshape(-1,3)); T.append(np.arange(k,k+len(P)*3).reshape(-1,3)); C.append(np.repeat(c,3,0))
    s=7 if near==1 else 3;a=np.arange(s)*2*np.pi/s;z=np.linspace(0,1,9);wob=np.cumsum(r.normal(0,.0016,(9,2)),0);R=.0125*(1-z)**.8+.0006;ring=np.stack([np.cos(a)[None]*R[:,None]+wob[:,:1],np.sin(a)[None]*R[:,None]+wob[:,1:],np.repeat(z[:,None],s,1)],-1);P=[]
    for i in range(8):
        for j in range(s): k=(j+1)%s;P+=[[ring[i,j],ring[i,k],ring[i+1,k]],[ring[i,j],ring[i+1,k],ring[i+1,j]]]
    P=np.array(P);tri(P,np.tile([.055,.042,.032],(len(P),1)))
    n=int((230 if not dead else 60)*near); zz=bare+(1-bare)*(np.sort(r.uniform(0,1,n))**1.08)*.985; ph=np.arange(n)*2.39996+r.normal(0,.5,n); side=1+.22*np.cos(ph-r.uniform(0,6.28))
    for zi,p,sd_ in zip(zz,ph,side):
        t=(zi-bare)/(1-bare); ln=fat*.155*((1-t)**.82)*min(1,.55+t*4)*r.uniform(.62,1.18)*sd_+.007; k=max(3,int(20*near**.5*ln/.15)); s=np.linspace(.10,1,k); el=.30-.75*(1-t)+r.normal(0,.10); d=np.array([np.cos(p),np.sin(p)]); w=np.array([-d[1],d[0]])
        x=s*ln; zc=zi+x*np.tan(el)*.62-(.32*(1-t)+.05)*x*x/ln+ (s**3)*ln*.13; c=np.stack([d[0]*x+wob[min(8,int(zi*8)),0],d[1]*x+wob[min(8,int(zi*8)),1],zc],1); out=[];cc=[]
        for m in range(1 if dead else 5 if near==1 else 3):
            sg=(-1)**m; sp=(.30+.30*(1-s))*ln*.92*r.uniform(.6,1.25,k)+.0035; fwd=r.uniform(.35,.95,k); dirv=np.stack([w[0]*sg+d[0]*fwd,w[1]*sg+d[1]*fwd,-.30+r.normal(0,.20,k)-.2*(1-t)],1) if m<4 else np.stack([d[0]+0*s,d[1]+0*s,r.normal(-.15,.2,k)],1); dirv/=np.linalg.norm(dirv,axis=1,keepdims=True); tip=c+dirv*(sp[:,None] if not dead else sp[:,None]*.5); th=(.0036+.012*sp/.05*.35)[:,None]*(1/near)**.62*(1 if not dead else .25)
            up=np.stack([d[0]*.7+r.normal(0,.3,k),d[1]*.7+r.normal(0,.3,k),r.normal(.1,.45,k)],1); out.append(np.stack([c-up*th,c+up*th,tip],1)); shade=(.62+.55*s)*r.uniform(.75,1.25,k); g=np.array([.030,.050,.020]) if not dead else np.array([.10,.09,.08]); cc.append(g[None]*shade[:,None]+np.array([.012,.012,0])*(s[:,None]**3))
        tri(np.concatenate(out),np.concatenate(cc))
    return np.concatenate(V),np.concatenate(T),np.concatenate(C)
col_=bpy.data.collections.new('trees')
kinds=[(1,1.,.06,0),(2,.78,.12,0),(3,1.15,.05,0),(4,.66,.22,0),(5,.9,.30,0),(6,.5,.05,1)]
# ---- what things are made of
def nodes(m): m.use_nodes=True; t=m.node_tree; t.nodes.clear(); return t
class G:
    def __init__(s,t): s.t=t
    def n(s,k,inp={},**p):
        x=s.t.nodes.new(k)
        for a,b in p.items(): setattr(x,a,b)
        for a,b in inp.items():
            i=x.inputs[a]
            if isinstance(b,bpy.types.NodeSocket): s.t.links.new(b,i)
            else: i.default_value=b
        return x
    def m(s,op,a,b=0.,c=None):
        d={0:a,1:b}
        if c is not None: d[2]=c
        return s.n('ShaderNodeMath',d,operation=op).outputs[0]
    def mixc(s,f,a,b,k='MIX'):
        x=s.t.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type=k
        for i,v in ((0,f),(6,a),(7,b)):
            if isinstance(v,bpy.types.NodeSocket): s.t.links.new(v,x.inputs[i])
            else: x.inputs[i].default_value=v if i==0 else (*v,1) if len(v)==3 else v
        return x.outputs[2]
f=open(A['sky'],'rb'); W,H=A.get('sw',2400),A.get('sh',1500); hi=np.frombuffer(f.read(12*W*H),'f4').reshape(H,W,3); lo=np.frombuffer(f.read(12*256*128),'f4').reshape(128,256,3); SUN=np.frombuffer(f.read(12),'f4')
def pic(n,a):
    i=bpy.data.images.new(n,a.shape[1],a.shape[0],alpha=False,float_buffer=True,is_data=True); i.pixels.foreach_set(np.concatenate([a,np.ones((*a.shape[:2],1),'f4')],2).astype('f4').ravel()); i.pack(); return i
HI,LO=pic('hi',hi),pic('lo',lo)
hz=hi[int(H*.012):int(H*.06)].mean(0); import numpy as _n
k=81; hz=np.stack([np.convolve(np.pad(hz[:,c],k//2,'edge'),np.ones(k)/k,'valid') for c in range(3)],1); HZ=pic('hz',np.repeat(hz[None,::4],4,0).astype('f4'))
def dirs(g,vec): # a direction to its bearing and height
    s=g.n('ShaderNodeSeparateXYZ',{0:vec}).outputs; a=g.m('ARCTAN2',s[0],s[1]); e=g.m('ARCSINE',g.m('MINIMUM',g.m('MAXIMUM',s[2],-1.),1.)); return a,e
beta=A.get('beta',.05)/1000; mist=A.get('mist',0.)/1000; HM=A.get('mh',45.)
def haze(g,shader): # the air in the way: more of it further off, less of it higher up, and the colour of the sky low down over there
    geo=g.n('ShaderNodeNewGeometry'); lp=g.n('ShaderNodeLightPath'); d=lp.outputs['Ray Length']; inc=g.n('ShaderNodeVectorMath',{0:geo.outputs['Incoming'],1:(-1,-1,-1)},operation='MULTIPLY').outputs[0]; a,e=dirs(g,inc)
    z=g.m('MAXIMUM',g.n('ShaderNodeSeparateXYZ',{0:geo.outputs['Position']}).outputs[2],1.)
    def layer(b,HH): r=g.m('DIVIDE',z,HH); return g.m('MULTIPLY',g.m('MULTIPLY',d,b),g.m('DIVIDE',g.m('SUBTRACT',1.,g.m('EXPONENT',g.m('MULTIPLY',r,-1.))),r))
    tau=layer(beta,1900.)
    if mist:
        nz=g.n('ShaderNodeTexNoise',{'Vector':g.n('ShaderNodeVectorMath',{0:geo.outputs['Position'],1:(.0011,.0011,.006)},operation='MULTIPLY').outputs[0],'Scale':1.,'Detail':4.}).outputs[0]; tau=g.m('ADD',tau,g.m('MULTIPLY',layer(mist,HM),g.m('ADD',g.m('MULTIPLY',g.m('MAXIMUM',g.m('SUBTRACT',g.m('MULTIPLY',nz,3.2),.75),.12),1-A.get('even',0.)),A.get('even',0.))))
    T=g.m('EXPONENT',g.m('MULTIPLY',tau,-1.)); u=g.m('ADD',g.m('DIVIDE',a,2.0943951),.5); c=g.n('ShaderNodeTexImage',{0:g.n('ShaderNodeCombineXYZ',{0:u,1:.5}).outputs[0]},image=HZ,extension='EXTEND').outputs[0]
    b=A.get('blue',[.62,.82,1.12]); hc=g.mixc(g.m('POWER',T,1.3),c,g.mixc(1.,c,tuple(b),'MULTIPLY')); em=g.n('ShaderNodeEmission',{0:hc,1:A.get('hazy',1.)}).outputs[0]; on=g.m('MAXIMUM',lp.outputs['Is Camera Ray'],lp.outputs['Is Glossy Ray']); return g.n('ShaderNodeMixShader',{0:g.m('MULTIPLY',g.m('SUBTRACT',1.,T),on),1:shader,2:em}).outputs[0]
def out(g,sh): g.n('ShaderNodeOutputMaterial',{0:sh})
def snowy(g,c,amount): # what's fallen on it, on whatever faces up
    n=g.n('ShaderNodeSeparateXYZ',{0:g.n('ShaderNodeNewGeometry').outputs['True Normal']}).outputs[2]; w=g.n('ShaderNodeTexNoise',{'Vector':g.n('ShaderNodeNewGeometry').outputs['Position'],'Scale':.35,'Detail':3.}).outputs[0]; f=g.m('MULTIPLY',g.m('MINIMUM',g.m('MAXIMUM',g.m('MULTIPLY',g.m('SUBTRACT',g.m('ADD',g.m('ABSOLUTE',n),g.m('MULTIPLY',w,.9)),.42),2.4),0.),1.),amount); return g.mixc(f,c,(.80,.84,.90))
ml=bpy.data.materials.new('land'); g=G(nodes(ml)); pos=g.n('ShaderNodeNewGeometry').outputs['Position']; c=g.n('ShaderNodeAttribute',attribute_name='tint').outputs[0]
nn=g.n('ShaderNodeTexNoise',{'Vector':pos,'Scale':.035,'Detail':7.,'Roughness':.62}).outputs[0]; c=g.mixc(1.,c,g.n('ShaderNodeCombineColor',{0:(k:=g.m('ADD',g.m('MULTIPLY',nn,1.3),.35)),1:k,2:k}).outputs[0],'MULTIPLY')
bp=g.n('ShaderNodeBump',{'Height':g.n('ShaderNodeTexNoise',{'Vector':g.n('ShaderNodeVectorMath',{0:pos,1:(1,1,.45)},operation='MULTIPLY').outputs[0],'Scale':.022,'Detail':9.,'Roughness':.66}).outputs[0],'Distance':34.,'Strength':.9}).outputs[0]
out(g,haze(g,g.n('ShaderNodeBsdfDiffuse',{'Color':c,'Roughness':.6,'Normal':bp}).outputs[0])); ter.materials.append(ml)
mt=bpy.data.materials.new('tree'); g=G(nodes(mt)); c=g.n('ShaderNodeAttribute',attribute_name='tint').outputs[0]; r=g.n('ShaderNodeObjectInfo').outputs['Random']; v=g.n('ShaderNodeCombineColor',{0:g.m('ADD',.62,g.m('MULTIPLY',r,.95)),1:g.m('ADD',.72,g.m('MULTIPLY',g.m('FRACT',g.m('MULTIPLY',r,7.31)),.6)),2:g.m('ADD',.7,g.m('MULTIPLY',g.m('FRACT',g.m('MULTIPLY',r,3.7)),.6))}).outputs[0]; c=g.mixc(1.,c,v,'MULTIPLY')
if winter: c=snowy(g,c,winter)
b=g.n('ShaderNodeBsdfDiffuse',{'Color':c}).outputs[0]; tr=g.n('ShaderNodeBsdfTranslucent',{'Color':g.mixc(1.,c,(1.15,1.2,.6),'MULTIPLY')}).outputs[0]; out(g,haze(g,g.n('ShaderNodeMixShader',{0:.30,1:b,2:tr}).outputs[0]))
for i,(s,fa,ba,de,ne) in enumerate([(*k,ne) for ne in (1.,.24,.09) for k in kinds]):
    V,F,C=tree(s,fa,ba,bool(de),ne); m=mesh(f't{i:02}',V,F,3,C,False); m.materials.append(mt); o=bpy.data.objects.new(f't{i:02}',m); col_.objects.link(o)
# water, with a little wind on it, less of it seen the further off
mw=bpy.data.materials.new('water'); g=G(nodes(mw)); pos=g.n('ShaderNodeNewGeometry').outputs['Position']; wind=A.get('wind',.30)
def rip(sx,sy,rot,det=3.): return g.n('ShaderNodeTexNoise',{'Vector':g.n('ShaderNodeMapping',{'Vector':pos,'Rotation':(0,0,rot),'Scale':(sx,sy,1)}).outputs[0],'Scale':1.,'Detail':det,'Roughness':.55}).outputs[0]
patch=g.m('MINIMUM',g.m('MAXIMUM',g.m('MULTIPLY',g.m('SUBTRACT',rip(.0035,.012,.12,4.),.40),5.),A.get('calm',.12)),1.)
hgt=g.m('ADD',g.m('ADD',g.m('MULTIPLY',rip(.045,.14,.2),.22),g.m('MULTIPLY',g.m('MULTIPLY',rip(.35,.95,.35),.075),patch)),g.m('MULTIPLY',g.m('MULTIPLY',rip(1.5,3.4,-.2),.020),patch))
if A.get('rain'):
    vo=g.n('ShaderNodeTexVoronoi',{'Vector':pos,'Scale':1.1}).outputs[0]; hgt=g.m('ADD',hgt,g.m('MULTIPLY',g.m('MULTIPLY',g.m('SINE',g.m('MULTIPLY',vo,34.)),g.m('EXPONENT',g.m('MULTIPLY',vo,-5.))),.010))
wb=g.n('ShaderNodeBump',{'Height':hgt,'Distance':1.,'Strength':wind}).outputs[0]; deep=A.get('deep',[.006,.020,.026]); fr=g.n('ShaderNodeFresnel',{0:1.333,1:wb}).outputs[0]
out(g,haze(g,g.n('ShaderNodeMixShader',{0:fr,1:g.n('ShaderNodeBsdfDiffuse',{0:(*deep,1)}).outputs[0],2:g.n('ShaderNodeBsdfGlossy',{'Roughness':A.get('gloss',.035),'Normal':wb},distribution='GGX').outputs[0]}).outputs[0]))
wm=mesh('water',np.array([[-4000,-1500,0],[4000,-1500,0],[4000,9000,0],[-4000,9000,0]]),np.array([[0,1,2,3]]),4); wm.materials.append(mw)
for m in (ter,wm): sc.collection.objects.link(bpy.data.objects.new(m.name,m))
# the forest: thicker near, and each tree somewhere it could stand
P=[]
for r0,r1,area,big in ((0,900,14,1.),(900,2600,38,1.12),(2600,5200,70,1.35),(5200,9500,190,1.7)):
    w=math.radians(FOV+8); n=int(w/2*(r1*r1-r0*r0)/area); a=math.radians(PAN)+rg.uniform(-w/2,w/2,n); d=np.sqrt(rg.uniform(r0*r0,r1*r1,n)); x=CAM[0]+d*np.sin(a); y=CAM[1]+d*np.cos(a); k=(rg.uniform(0,1,n)<samp(forest,x,y))&(np.abs(x-X0-L/2)<L/2-50)&(d>35); x,y=x[k],y[k]
    up=np.clip((900-samp(h,x,y))/700,.25,1); gr=samp(n3,x,y); size=(17+7*gr+rg.normal(0,4.2,len(x))+8*(rg.uniform(0,1,len(x))**6))*(.45+.55*up)*big**.5; edge=np.clip(samp(sd,x,y)/35,.5,1); P.append(np.stack([x,y,samp(h,x,y)-.3,np.clip(size*edge,3.5,38),big+0*x,d[k]],1))
P=np.concatenate(P); print('trees',len(P),round(time.time()-t0,1),flush=True)
pm=bpy.data.meshes.new('pts'); pm.vertices.add(len(P)); pm.vertices.foreach_set('co',P[:,:3].astype('f4').ravel())
def att(n,k,v): a=pm.attributes.new(n,k,'POINT'); a.data.foreach_set('vector' if k=='FLOAT_VECTOR' else 'value',v)
att('kind','INT',(rg.choice(6,len(P),p=[.26,.25,.17,.20,.11,.01])+6*(P[:,5]>520)+6*(P[:,5]>1900)).astype('i4')); att('rot','FLOAT_VECTOR',np.stack([rg.normal(0,.025,len(P)),rg.normal(0,.025,len(P)),rg.uniform(0,6.283,len(P))],1).astype('f4').ravel()); fatn=P[:,4]*rg.uniform(.88,1.2,len(P)); att('size','FLOAT_VECTOR',np.stack([P[:,3]*fatn,P[:,3]*fatn,P[:,3]],1).astype('f4').ravel()); pm.update()
po=bpy.data.objects.new('forest',pm); sc.collection.objects.link(po); ng=bpy.data.node_groups.new('stand','GeometryNodeTree'); ng.interface.new_socket('Geometry',in_out='INPUT',socket_type='NodeSocketGeometry'); ng.interface.new_socket('Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry'); g=G(ng)
def rd(n,k): x=ng.nodes.new('GeometryNodeInputNamedAttribute'); x.data_type=k; x.inputs[0].default_value=n; return x.outputs[0]
gi=g.n('NodeGroupInput'); ci=g.n('GeometryNodeCollectionInfo',{'Collection':col_,'Separate Children':True,'Reset Children':True}); eu=g.n('FunctionNodeEulerToRotation',{0:rd('rot','FLOAT_VECTOR')}).outputs[0]; ip=g.n('GeometryNodeInstanceOnPoints',{'Points':gi.outputs[0],'Instance':ci.outputs[0],'Pick Instance':True,'Instance Index':rd('kind','INT'),'Rotation':eu,'Scale':rd('size','FLOAT_VECTOR')}); g.n('NodeGroupOutput',{0:ip.outputs[0]}); po.modifiers.new('g','NODES').node_group=ng
# the sky, and the sun in it
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes.clear(); g=G(w.node_tree); gd=g.n('ShaderNodeTexCoord').outputs['Generated']; a,e=dirs(g,gd); U=g.n('ShaderNodeCombineXYZ',{0:g.m('ADD',g.m('DIVIDE',a,2.0943951),.5),1:g.m('DIVIDE',e,1.2217305)}).outputs[0]; V=g.n('ShaderNodeCombineXYZ',{0:g.m('ADD',g.m('DIVIDE',a,6.2831853),.5),1:g.m('ADD',g.m('DIVIDE',e,3.1415927),.5)}).outputs[0]
inn=g.m('MULTIPLY',g.m('LESS_THAN',g.m('ABSOLUTE',a),1.04),g.m('LESS_THAN',g.m('ABSOLUTE',g.m('SUBTRACT',e,.6095)),.609)); lp=g.n('ShaderNodeLightPath'); inn=g.m('MULTIPLY',inn,g.m('MAXIMUM',lp.outputs['Is Camera Ray'],lp.outputs['Is Glossy Ray']))
g.n('ShaderNodeOutputWorld',{0:g.n('ShaderNodeBackground',{0:g.mixc(inn,g.n('ShaderNodeTexImage',{0:V},image=LO,extension='EXTEND').outputs[0],g.n('ShaderNodeTexImage',{0:U},image=HI,extension='EXTEND').outputs[0])}).outputs[0]})
S=max(SUN.max(),1e-6); l=bpy.data.lights.new('sun','SUN'); l.energy=float(S)*A.get('sunk',1.); l.color=tuple(float(x) for x in SUN/S); l.angle=math.radians(A.get('soft',.53)); so=bpy.data.objects.new('sun',l); el,sa=math.radians(A['el']),math.radians(A['az']); so.rotation_euler=(-Vector((math.cos(el)*math.sin(sa),math.cos(el)*math.cos(sa),math.sin(el)))).to_track_quat('-Z','Y').to_euler(); so.visible_glossy=not A.get('noglint',0); sc.collection.objects.link(so)
cd=bpy.data.cameras.new('c'); cd.lens_unit='FOV'; cd.angle=math.radians(FOV); cd.shift_y=A.get('shift',.10); cd.clip_end=40000; co=bpy.data.objects.new('c',cd); co.location=CAM; co.rotation_euler=(math.pi/2,0,-math.radians(PAN)); sc.collection.objects.link(co); sc.camera=co
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=A.get('spp',48); cy.use_adaptive_sampling=True; cy.adaptive_threshold=.02; cy.use_denoising=True; cy.denoiser='OPENIMAGEDENOISE'; cy.max_bounces=4; cy.diffuse_bounces=1; cy.glossy_bounces=2; cy.transmission_bounces=2; cy.sample_clamp_indirect=6; cy.caustics_reflective=False
z=A.get('size',1.); sc.render.resolution_x=int(1400*z); sc.render.resolution_y=int(1120*z); sc.render.threads_mode='FIXED'; sc.render.threads=A.get('threads',4); im=sc.render.image_settings; im.file_format='OPEN_EXR'; im.color_mode='RGB'; im.color_depth='16'; sc.render.filepath=A['out']; sc.render.use_persistent_data=False
cy.use_auto_tile=False; print('built',round(time.time()-t0,1),flush=True); bpy.ops.render.render(write_still=True)
i=bpy.data.images.load(A['out']); a=np.empty(i.size[0]*i.size[1]*4,'f4'); i.pixels.foreach_get(a); np.save(A['out'].replace('.exr','.npy'),a.reshape(i.size[1],i.size[0],4)[::-1,:,:3].astype('f2')); print('done',round(time.time()-t0,1),flush=True)
