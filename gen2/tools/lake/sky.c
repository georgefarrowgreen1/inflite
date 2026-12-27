// The air and the clouds in it: light scattered by air, dust and ozone (with what's scattered more than once), and clouds marched through as volumes.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{float x,y,z;}V; static inline V v3(float a,float b,float c){return (V){a,b,c};} static inline V ad(V a,V b){return v3(a.x+b.x,a.y+b.y,a.z+b.z);} static inline V mu(V a,V b){return v3(a.x*b.x,a.y*b.y,a.z*b.z);} static inline V sc(V a,float s){return v3(a.x*s,a.y*s,a.z*s);} static inline float dt(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static inline V ex(V a){return v3(expf(-a.x),expf(-a.y),expf(-a.z));}
static float P(int c,char**v,const char*k,float d){size_t n=strlen(k);for(int i=1;i<c;i++)if(!strncmp(v[i],k,n)&&v[i][n]=='=')return atof(v[i]+n+1);return d;}
static const float R=6360e3f,TOP=6460e3f; static V bR={5.802e-6f,13.558e-6f,33.1e-6f},bO={.65e-6f,1.881e-6f,.085e-6f}; static float mie; static V sun; static float E0;
static V ext(float h,float*r,float*m){*r=expf(-h/8000);*m=mie*expf(-h/1200);float o=fmaxf(0,1-fabsf(h-25000)/15000);return ad(ad(sc(bR,*r),sc(v3(4.44e-6f,4.44e-6f,4.44e-6f),*m)),sc(bO,o));}
static float toTop(float r,float c){float d=r*r*(c*c-1)+TOP*TOP;return -r*c+sqrtf(fmaxf(d,0));}
#define TH 96
#define TM 512
static V TL[TH][TM],MS[32][32];
static V T(float h,float c){float r=R+h,hor=-sqrtf(fmaxf(0,1-(R/r)*(R/r)));if(c<hor-.004f)return v3(0,0,0);float fade=fminf(1,(c-hor+.004f)/.008f);float y=sqrtf(fmaxf(h,0)/100e3f)*(TH-1),x=(c>0?.5f+.5f*sqrtf(c):.5f-.5f*sqrtf(-c))*(TM-1);int I=x,J=y;if(I>TM-2)I=TM-2;if(J>TH-2)J=TH-2;float u=x-I,w=y-J;V a=ad(sc(TL[J][I],1-u),sc(TL[J][I+1],u)),b=ad(sc(TL[J+1][I],1-u),sc(TL[J+1][I+1],u));return sc(ad(sc(a,1-w),sc(b,w)),fade);}
static V ms(float h,float c){float x=(c*.5f+.5f)*31,y=fminf(1,h/100e3f)*31;int I=x,J=y;if(I>30)I=30;if(J>30)J=30;float u=x-I,w=y-J;return ad(sc(ad(sc(MS[J][I],1-u),sc(MS[J][I+1],u)),1-w),sc(ad(sc(MS[J+1][I],1-u),sc(MS[J+1][I+1],u)),w));}
static float hg(float c,float g){return (1-g*g)/(12.566f*powf(1+g*g-2*g*c,1.5f));}
// light from the air between here and `far`, and what's left of what's behind it
static V air(V d,float far,int n,V*tr,V o){float r0=R+o.z,end=toTop(r0,d.z),b=r0*d.z,dd=b*b-(r0*r0-R*R);if(d.z<0&&dd>0)end=-b-sqrtf(dd);if(far<end)end=far;float cs=dt(d,sun),pr=.0596831f*(1+cs*cs),pm=.8f*hg(cs,.76f)+.2f*hg(cs,.2f);V L=v3(0,0,0),t=v3(0,0,0);float s=0;for(int i=0;i<n;i++){float a=(i+1.f)/n,s1=end*a*a,ds=s1-s,q=s+ds*.5f;s=s1;V p=v3(o.x+d.x*q,o.y+d.y*q,r0+d.z*q);float r=sqrtf(dt(p,p)),h=fmaxf(r-R,0),c=dt(p,sun)/r,ra,mi;V e=ext(h,&ra,&mi);V half=ad(t,sc(e,ds*.5f));t=ad(t,sc(e,ds));V S=ad(sc(bR,ra*pr),sc(v3(3.996e-6f,3.996e-6f,3.996e-6f),mi*pm)),A=ad(sc(bR,ra),sc(v3(3.996e-6f,3.996e-6f,3.996e-6f),mi));L=ad(L,sc(mu(ex(half),ad(mu(S,T(h,c)),mu(A,ms(h,c)))),ds));}
  *tr=ex(t);return sc(L,E0);}
static void luts(){for(int j=0;j<TH;j++)for(int i=0;i<TM;i++){float y=(float)j/(TH-1),x=(float)i/(TM-1),h=y*y*100e3f,c=x>.5f?powf(2*x-1,2):-powf(1-2*x,2),r0=R+h,e=toTop(r0,c);V t=v3(0,0,0);for(int k=0;k<60;k++){float s=e*(k+.5f)/60,r=sqrtf(r0*r0+s*s+2*r0*s*c),a,b;t=ad(t,sc(ext(fmaxf(r-R,0),&a,&b),e/60));}TL[j][i]=ex(t);}
  V keep=sun;for(int j=0;j<32;j++)for(int i=0;i<32;i++){float h=j/31.f*100e3f+5,c=i/31.f*2-1;V L=v3(0,0,0),F=v3(0,0,0);V s=v3(sqrtf(fmaxf(0,1-c*c)),0,c);for(int a=0;a<8;a++)for(int b=0;b<8;b++){float z=2*(a+.5f)/8-1,p=6.28318f*(b+.5f)/8,q=sqrtf(1-z*z);V d=v3(q*cosf(p),q*sinf(p),z);float r0=R+h,e=toTop(r0,z),B=r0*z,D=B*B-(r0*r0-R*R);int g=0;if(z<0&&D>0){e=-B-sqrtf(D);g=1;}V t=v3(0,0,0);for(int k=0;k<20;k++){float x=e*(k+.5f)/20;V u=v3(d.x*x,d.y*x,r0+d.z*x);float r=sqrtf(dt(u,u)),H=fmaxf(r-R,0),ra,mi;V E=ext(H,&ra,&mi);t=ad(t,sc(E,e/20));V A=ad(sc(bR,ra),sc(v3(3.996e-6f,3.996e-6f,3.996e-6f),mi)),W=mu(ex(t),A);L=ad(L,sc(mu(W,T(H,dt(u,s)/r)),e/20/12.566f/64));F=ad(F,sc(W,e/20/64));}if(g){V u=v3(d.x*e,d.y*e,r0+d.z*e);float cc=dt(u,s)/R;if(cc>0)L=ad(L,sc(mu(ex(t),T(0,cc)),cc*.15f/3.1416f/64));}}MS[j][i]=v3(L.x/(1-F.x),L.y/(1-F.y),L.z/(1-F.z));}sun=keep;}
// noise kept in blocks that repeat
#define B 128
static float *N1,*N2;static inline unsigned hs(int x,int y,int z,unsigned s){unsigned n=x*374761393u+y*668265263u+z*2147483629u+s*1274126177u;n=(n^(n>>13))*1274126177u;n=(n^(n>>15))*2246822519u;return n^(n>>13);}
static float gn(float x,float y,float z,int p,int s){int i=floorf(x),j=floorf(y),k=floorf(z);float u=x-i,v=y-j,w=z-k,r=0;float U=u*u*u*(u*(u*6-15)+10),VV=v*v*v*(v*(v*6-15)+10),W=w*w*w*(w*(w*6-15)+10);for(int a=0;a<8;a++){int X=a&1,Y=a>>1&1,Z=a>>2;unsigned h=hs((i+X)%p,(j+Y)%p,(k+Z)%p,s);float t=(h&1023)/1023.f*2-1,f=(h>>10&1023)/1023.f*6.28318f,q=sqrtf(1-t*t);r+=(q*cosf(f)*(u-X)+q*sinf(f)*(v-Y)+t*(w-Z))*(X?U:1-U)*(Y?VV:1-VV)*(Z?W:1-W);}return r*1.6f;}
static float wo(float x,float y,float z,int p,int s){int i=floorf(x),j=floorf(y),k=floorf(z);float m=9;for(int c=-1;c<=1;c++)for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){unsigned h=hs((i+a+p)%p,(j+b+p)%p,(k+c+p)%p,s);float dx=i+a+(h&1023)/1023.f-x,dy=j+b+(h>>10&1023)/1023.f-y,dz=k+c+(h>>20&1023)/1023.f-z,d=dx*dx+dy*dy+dz*dz;if(d<m)m=d;}return 1-fminf(1,sqrtf(m));}
static float tri(const float*n,float x,float y,float z){x-=floorf(x);y-=floorf(y);z-=floorf(z);x*=B;y*=B;z*=B;int i=x,j=y,k=z;x-=i;y-=j;z-=k;i&=B-1;j&=B-1;k&=B-1;int I=(i+1)&(B-1),J=(j+1)&(B-1),K=(k+1)&(B-1);
#define G(a,b,c) n[((c)*B+(b))*B+(a)]
  return ((G(i,j,k)*(1-x)+G(I,j,k)*x)*(1-y)+(G(i,J,k)*(1-x)+G(I,J,k)*x)*y)*(1-z)+((G(i,j,K)*(1-x)+G(I,j,K)*x)*(1-y)+(G(i,J,K)*(1-x)+G(I,J,K)*x)*y)*z;}
static void noise(){N1=malloc(4*B*B*B);N2=malloc(4*B*B*B);
#pragma omp parallel for
  for(int k=0;k<B;k++)for(int j=0;j<B;j++)for(int i=0;i<B;i++){float x=(float)i/B,y=(float)j/B,z=(float)k/B,p=0,a=.5f;for(int o=0;o<4;o++){int f=4<<o;p+=a*gn(x*f,y*f,z*f,f,o+1);a*=.5f;}float w=.6f*wo(x*4,y*4,z*4,4,21)+.28f*wo(x*8,y*8,z*8,8,22)+.12f*wo(x*16,y*16,z*16,16,23);p=p*.75f+.5f;N1[(k*B+j)*B+i]=p*.5f+w*.62f;N2[(k*B+j)*B+i]=.55f*wo(x*6,y*6,z*6,6,31)+.3f*wo(x*12,y*12,z*12,12,32)+.15f*wo(x*24,y*24,z*24,24,33);}}
static float base,thick,cover,dens,size,flat,ox,oy,ragged,cirrus,cirrusH;
static float rm(float x,float a,float b){return (x-a)/(b-a);} static float cl(float x){return x<0?0:x>1?1:x;}
static float cloud(V p,float h,int fine){float y=(h-base)/thick;if(y<=0||y>=1)return 0;float s=1/size,x=(p.x+ox)*s,z=(p.y+oy)*s;float big=tri(N1,x*.21f,z*.21f,.37f),cov=cl(cover+(big-.62f)*1.5f*(1-flat));if(cov<=.01f)return 0;
  float prof=cl(y/.10f)*cl(rm(y,1,flat>.5f?.75f:.25f+.3f*cov));float n=tri(N1,x,z,h*s*1.25f+.1f);float d=n*prof;d=rm(d,1.02f-cov*.78f,1.02f);if(d<=0)return 0;if(fine){float e=tri(N2,x*4.3f,z*4.3f,h*s*4.6f),e2=tri(N2,x*13.1f,z*13.1f,h*s*13.7f);e=e*.68f+e2*.32f;e=y<.25f?1-(1-e):e;d-=ragged*(1-cl(d*1.6f))*(1-e)*.55f;if(d<=0)return 0;}return cl(d*2.2f)*dens;}
static V amb,gnd; static float under=1;
static float wisp(float x,float y){float a=x*.8f-y*.6f,b=(x*.6f+y*.8f);float w=tri(N1,a/60000,b/60000,.7f)*.35f;float f=tri(N1,a/52000+w,b/15000+w*.7f,.2f)*.6f+tri(N1,a/17000+w,b/4200,.5f)*.28f+tri(N2,a/7000+w,b/1500,.5f)*.12f;return f;}
static V look(V d,int hi,float*seen){V o=v3(0,0,60),tr;V sky=air(d,1e9f,hi?40:24,&tr,o);*seen=1;if(d.z<=.0008f)return sc(sky,under);float r0=R+60,b=r0*d.z;V C=v3(0,0,0);float Tc=1;V res=sky;float cs=dt(d,sun);
  // ice, high up and thin
  if(cirrus>0){float q=R+cirrusH,s=-b+sqrtf(b*b+q*q-r0*r0);float f=cl(rm(wisp(d.x*s+ox,d.y*s+oy),.60f-.12f*cirrus,.95f-.1f*cirrus));f=f*f*(3-2*f)*1.3f*cirrus;if(f>0){V t,L=air(d,s,16,&t,o),I=T(cirrusH,sun.z+.02f);float ph=.75f*hg(cs,.72f)+.25f*hg(cs,-.1f)+.03f;V c=ad(sc(I,E0*ph*1.1f),sc(amb,.8f));float a=1-expf(-f);res=ad(sc(res,1-a),sc(ad(L,mu(t,c)),a));*seen*=1-a;}}
  if(cover>0){float q0=R+base,q1=R+base+thick,s0=-b+sqrtf(b*b+q0*q0-r0*r0),s1=-b+sqrtf(b*b+q1*q1-r0*r0);if(s0<110e3f){float len=fminf(s1-s0,thick*9);int n=hi?72:28;float ds=len/n,j=(hs((int)(d.x*1e5f),(int)(d.y*1e5f),(int)(d.z*1e5f),3)&1023)/1023.f,mean=0,mw=0;
    for(int i=0;i<n&&Tc>.01f;i++){float s=s0+(i+j)*ds;V p=v3(d.x*s,d.y*s,r0+d.z*s);float h=sqrtf(dt(p,p))-R,k=cloud(p,h,1);if(k<=0)continue;float tau=0,st=thick*.05f,x=st*.5f;for(int l=0;l<6;l++){V q=ad(p,sc(sun,x));float H=sqrtf(dt(q,q))-R;if(H>base+thick)break;tau+=cloud(q,H,l<3)*st;x+=st*.5f;st*=1.75f;x+=st*.5f;}
      V I=T(h,sun.z+.012f);float a=1,e=1,g=1,sum=0;for(int m=0;m<4;m++){sum+=a*(.72f*hg(cs,.80f*g)+.28f*hg(cs,-.25f*g))*expf(-tau*e);a*=.62f;e*=.42f;g*=.6f;}float y=cl((h-base)/thick);V S=ad(sc(I,E0*sum),ad(sc(amb,(.35f+.65f*y)),sc(gnd,.35f*(1-y))));float t=expf(-k*ds),w=Tc*(1-t);C=ad(C,sc(S,w));mean+=s*w;mw+=w;Tc*=t;}
    if(mw>0){mean/=mw;V t,L=sc(air(d,mean,18,&t,o),under);res=ad(ad(sc(L,1-Tc),mu(t,C)),sc(res,Tc));*seen*=Tc;}}}
  return res;}
int main(int c,char**v){float el=P(c,v,"el",30)*.0174533f,az=P(c,v,"az",-60)*.0174533f;sun=v3(cosf(el)*sinf(az),cosf(el)*cosf(az),sinf(el));E0=P(c,v,"E",20);mie=P(c,v,"mie",1);base=P(c,v,"base",1500);thick=P(c,v,"thick",1400);cover=P(c,v,"cover",.4f);dens=P(c,v,"dens",.03f);size=P(c,v,"size",9000);flat=P(c,v,"flat",0);ox=P(c,v,"ox",0);oy=P(c,v,"oy",0);ragged=P(c,v,"ragged",1);cirrus=P(c,v,"cirrus",0);cirrusH=P(c,v,"cirrusH",9000);under=P(c,v,"under",1);float stars=P(c,v,"stars",0),fog=P(c,v,"fog",0),fogl=P(c,v,"fogl",.6),disc=P(c,v,"disc",0);int W=P(c,v,"w",2400),H=P(c,v,"h",1500);
  luts();noise();{V a=v3(0,0,0);float n=0;for(int i=0;i<6;i++)for(int j=0;j<12;j++){float z=(i+.5f)/6,p=j*.5236f,q=sqrtf(1-z*z);V t,o=v3(0,0,2000);a=ad(a,air(v3(q*cosf(p),q*sinf(p),z),1e9f,20,&t,o));n++;}amb=sc(a,1/n);V i=T(0,sun.z);gnd=sc(ad(sc(i,E0*fmaxf(sun.z,0)/3.1416f),amb),.12f);}
  float*im=malloc(12L*W*H);  // ahead: az -60..60, height above the horizon 0..70 (finer near it)
#pragma omp parallel for schedule(dynamic,4)
  for(int j=0;j<H;j++)for(int i=0;i<W;i++){float a=((i+.5f)/W*2-1)*1.0471976f,t=(j+.5f)/H,e=t*1.2217305f;V d=v3(cosf(e)*sinf(a),cosf(e)*cosf(a),sinf(e));float seen;V L=look(d,1,&seen);
    if(fog>0){float ff=1-expf(-fog/fmaxf(d.z,.004f)),up=.72f+.28f*fmaxf(0,dt(d,sun));V o=v3(0,0,60),t,A=air(v3(sinf(a),cosf(a),.02f),1e9f,24,&t,o);float g=(A.x+A.y+A.z)/3*fogl*up;V Q=ad(sc(A,.18f*fogl*up),sc(v3(.985f,1,1.03f),.82f*g));L=ad(sc(L,1-ff),sc(Q,ff));}
    if(stars>0){float u=a*cosf(e)*1000,w=e*1000;int I=floorf(u/5.5f),J=floorf(w/5.5f);for(int q=0;q<9;q++){int X=I+q%3-1,Y=J+q/3-1;unsigned h=hs(X,Y,7,99);if((h&255)<44){float sx=(X+(h>>8&255)/255.f)*5.5f,sy=(Y+(h>>16&255)/255.f)*5.5f,r2=(u-sx)*(u-sx)+(w-sy)*(w-sy),m=powf((hs(X,Y,11,98)&1023)/1023.f,22)*2.2f+powf((h>>24)/255.f,3)*.045f;float k=stars*m*expf(-r2/.26f)*seen*cl(e*5);L=ad(L,v3(k*.9f,k*.95f,k*1.05f));}}}
    if(disc>0){float r=acosf(fminf(1,dt(d,sun))),k=disc*cl((.0125f-r)/.0010f+.5f);if(k>0){V t=T(60,sun.z);float m=stars>0?.78f+.42f*gn(a*150+50,e*150+50,3,512,5)+.16f*gn(a*420+50,e*420+50,3,512,6):1;L=ad(L,sc(t,k*m*seen));}}
    float*o=im+3*((long)j*W+i);o[0]=L.x;o[1]=L.y;o[2]=L.z;}
  FILE*f=fopen(v[1],"wb");fwrite(im,12,(long)W*H,f);
  int w=256,h2=128;float*lo=malloc(12*w*h2);
#pragma omp parallel for schedule(dynamic,2)
  for(int j=0;j<h2;j++)for(int i=0;i<w;i++){float a=((i+.5f)/w*2-1)*3.1415927f,e=((j+.5f)/h2-.5f)*3.1415927f,s;V d=v3(cosf(e)*sinf(a),cosf(e)*cosf(a),sinf(e));V L=e>0?look(d,0,&s):gnd;float*o=lo+3*(j*w+i);o[0]=L.x;o[1]=L.y;o[2]=L.z;}
  fwrite(lo,12,w*h2,f);V t=T(60,sun.z);float s;look(sun.z>0?sun:v3(0,1,0),0,&s);V I=sc(t,E0*(.02f+.98f*s));fwrite(&I,12,1,f);fclose(f);printf("%s sun %.3f %.3f %.3f seen %.2f amb %.3f %.3f %.3f\n",v[1],I.x,I.y,I.z,s,amb.x,amb.y,amb.z);}
