// The valley: a range pushed up from below while rivers wear it down, coarse first and then finer. ./range 4 range.f32 writes how high each place is above the lake, and how far from its shore.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define M 1024
static int N;
static float *h; static const float X0=-7000,Y0=-900,L=14000; 
static float hashf(int x,int y,int s){unsigned n=x*374761393u+y*668265263u+s*2147483647u*7u+s*1274126177u;n=(n^(n>>13))*1274126177u;n^=n>>16;return n/4294967295.0f;}
static void grad(int x,int y,int s,float*gx,float*gy){float a=hashf(x,y,s)*6.2831853f;*gx=cosf(a);*gy=sinf(a);}
static float pn(float x,float y,int s){int i=floorf(x),j=floorf(y);float u=x-i,v=y-j,a[4];for(int k=0;k<4;k++){float gx,gy;int di=k&1,dj=k>>1;grad(i+di,j+dj,s,&gx,&gy);a[k]=gx*(u-di)+gy*(v-dj);}float U=u*u*u*(u*(u*6-15)+10),V=v*v*v*(v*(v*6-15)+10);return 1.5f*((a[0]*(1-U)+a[1]*U)*(1-V)+(a[2]*(1-U)+a[3]*U)*V);}
static float fbm(float x,float y,int o,int s){float a=.5,r=0;for(int k=0;k<o;k++){r+=a*pn(x,y,s+k);float t=x*.8f-y*.6f;y=(x*.6f+y*.8f)*2.03f;x=t*2.03f;a*=.5f;}return r;}
static float ss(float a,float b,float x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
typedef struct{float x,y,h,r;}P;
static P pk[]={{-1150,7300,2500,2100},{-300,8700,1900,1900},{-3300,8000,1700,2300},{1700,9300,1750,2000},{3300,8300,1450,2000},{5200,9000,1700,2400},{-5600,6900,1500,2300},{-3700,3700,1150,1700},{2650,3000,1150,1500},{4600,4600,1050,2100},{6300,6500,1250,2000},{-6500,10500,1700,2500},{2600,11500,1700,2600},{-2500,1100,750,1100},{1900,900,620,900}};

static float lakeD(float x,float y){float wx=x+260*fbm(x/1700,y/1700,4,11)+45*fbm(x/260,y/260,4,17),wy=y+260*fbm(x/1700,y/1700,4,31);
  float ax=-120+330*sinf((wy+300)/2300)+.03f*wy,half=700-.075f*wy;if(half<90)half=90;return fabsf(wx-ax)-half+ss(4300,5400,wy)*1500;}

static float up[M*M],sd[M*M],A[M*M],dist[M*M],g[M*M];static int rc[M*M],nd[M*M+1],dl[M*M],st[M*M],cnt[M*M];static unsigned char dn[M*M];
typedef struct{float z;int q;}Q;static Q hp[M*M+9];static int hn;
static void push(float z,int q){int k=hn++;while(k){int p=(k-1)/2;if(hp[p].z<=z)break;hp[k]=hp[p];k=p;}hp[k]=(Q){z,q};}
static Q pop(){Q r=hp[0],l=hp[--hn];int k=0;for(;;){int c=2*k+1;if(c>=hn)break;if(c+1<hn&&hp[c+1].z<hp[c].z)c++;if(hp[c].z>=l.z)break;hp[k]=hp[c];k=c;}hp[k]=l;return r;}
static int fixd(int q){int i=q%N,j=q/N;return sd[q]<=0||i==0||j==0||i==N-1||j==N-1;}
static void flood(){hn=0;memset(dn,0,N*N);for(int q=0;q<N*N;q++)if(fixd(q)){dn[q]=1;push(h[q],q);}while(hn){Q a=pop();int i=a.q%N,j=a.q/N;for(int dj=-1;dj<=1;dj++)for(int di=-1;di<=1;di++){int x=i+di,y=j+dj;if(x<0||y<0||x>=N||y>=N)continue;int o=y*N+x;if(dn[o])continue;dn[o]=1;float z=a.z+.02f+.03f*hashf(x,y,77);if(h[o]<z)h[o]=z;push(h[o],o);}}}
static void set(){
#pragma omp parallel for schedule(dynamic,8)
  for(int j=0;j<N;j++)for(int i=0;i<N;i++){int q=j*N+i;float x=X0+L*(i+.5f)/N,y=Y0+L*(j+.5f)/N;sd[q]=lakeD(x,y);
    float m=0;for(unsigned k=0;k<sizeof pk/sizeof*pk;k++){float dx=x-pk[k].x,dy=y-pk[k].y;m+=pk[k].h/2350*expf(-(dx*dx+dy*dy)/(pk[k].r*pk[k].r)*1.6f);}
    float w=1+.7f*fbm(x/1700,y/1700,4,131);up[q]=(.10f+m)*(.16f+.84f*ss(0,1250,sd[q]))*fmaxf(.2f,w);}}
static void run(int IT,float U){const float cell=L/N,K=.0055f,m=.45f;
  for(int t=0;t<IT;t++){flood();
#pragma omp parallel for
    for(int q=0;q<N*N;q++){rc[q]=q;if(fixd(q))continue;float b=0;for(int dj=-1;dj<=1;dj++)for(int di=-1;di<=1;di++)if(di||dj){int o=q+dj*N+di;float l=(di&&dj)?1.41421f*cell:cell,s=(h[q]-h[o])/l;if(s>b){b=s;rc[q]=o;dist[q]=l;}}}
    memset(nd,0,sizeof nd);for(int q=0;q<N*N;q++)nd[rc[q]+1]++;for(int q=0;q<N*N;q++)nd[q+1]+=nd[q];memset(cnt,0,sizeof cnt);for(int q=0;q<N*N;q++)dl[nd[rc[q]]+cnt[rc[q]]++]=q;
    int n=0;for(int q=0;q<N*N;q++)if(rc[q]==q){int a=n;st[n++]=q;while(a<n){int z=st[a++];for(int k=nd[z];k<nd[z+1];k++)if(dl[k]!=z)st[n++]=dl[k];}}
    for(int q=0;q<N*N;q++)A[q]=cell*cell;for(int k=n-1;k>=0;k--){int q=st[k];if(rc[q]!=q)A[rc[q]]+=A[q];}
    for(int k=0;k<n;k++){int q=st[k];if(rc[q]==q)continue;int i=q%N,j=q/N;float X=i*cell,Y=j*cell,hard=.6f+.9f*(.5f+pn(X/330,Y/330,9)*.5f);float f=K*powf(A[q],m)/dist[q]*hard;h[q]=(h[q]+U*up[q]+f*h[rc[q]])/(1+f);float mx=h[rc[q]]+dist[q]*(1.0f+.75f*(.5f+.5f*pn(X/210,Y/210,3)));if(h[q]>mx)h[q]=mx;}
  }}
int main(int c,char**v){h=malloc(4*M*M);N=256;set();for(int q=0;q<N*N;q++)h[q]=sd[q]<=0?0:15*hashf(q,3,5);float U=atof(v[1]);run(260,U);
  for(;N<M;){int o=N;memcpy(g,h,4*o*o);N*=2;set();for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=fminf(fmaxf((i+.5f)/2-.5f,0),o-1.01f),y=fminf(fmaxf((j+.5f)/2-.5f,0),o-1.01f);int I=x,J=y;x-=I;y-=J;int q=j*N+i;h[q]=sd[q]<=0?0:(g[J*o+I]*(1-x)+g[J*o+I+1]*x)*(1-y)+(g[J*o+o+I]*(1-x)+g[J*o+o+I+1]*x)*y+2*hashf(i,j,8);}run(N==512?70:28,U);}
  for(int q=0;q<N*N;q++)if(sd[q]<=0)h[q]=fmaxf(-40,sd[q]*.16f);
  FILE*f=fopen(v[2],"wb");fwrite(h,4,N*N,f);fwrite(sd,4,N*N,f);fclose(f);float mx=0;for(int i=0;i<N*N;i++)if(h[i]>mx)mx=h[i];printf("highest %.0f\n",mx);}
