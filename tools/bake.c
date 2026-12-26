// Bakes the light in the house. usage: bake <scene.bin> <out.bin> <rays> <bounces> [1: also keep the bounced light on its own]
// scene.bin: int32 ntri, nlamp; float sunDir[3], sun[3], skyTop[3], skyHorizon[3], ground[3];
//   per triangle: float v[9], albedo[3], emit[3]; per lamp: float pos[3], rgb[3], kind(0 pendant, 1 bare)
// cc -O3 -march=native -ffast-math -fopenmp tools/bake.c -o bake -lm
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
typedef struct{float x,y,z;}V; 
static inline V v(float x,float y,float z){V r={x,y,z};return r;} static inline V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static inline V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);}
static inline V mul(V a,float k){return v(a.x*k,a.y*k,a.z*k);} static inline V had(V a,V b){return v(a.x*b.x,a.y*b.y,a.z*b.z);} static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V cross(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);} static inline V nrm(V a){return mul(a,1/sqrtf(dot(a,a)+1e-20f));}
typedef struct{V a,e1,e2,n,alb,em;}T; typedef struct{V lo,hi;int l,r,s,n;}N; typedef struct{V p,c;float k;}L;
static T*tr;static N*nd;static int*ix,nn;static V*cn;static V sunD,sunC,skyT,skyH,gnd;static L*lp;static int nl;
static float ax(V a,int k){return k==0?a.x:k==1?a.y:a.z;}
static int build(int s,int n){int id=nn++;V lo=v(1e9,1e9,1e9),hi=v(-1e9,-1e9,-1e9),cl=lo,ch=hi;
 for(int i=s;i<s+n;i++){T*t=tr+ix[i];V p[3]={t->a,add(t->a,t->e1),add(t->a,t->e2)};for(int k=0;k<3;k++){lo=v(fminf(lo.x,p[k].x),fminf(lo.y,p[k].y),fminf(lo.z,p[k].z));hi=v(fmaxf(hi.x,p[k].x),fmaxf(hi.y,p[k].y),fmaxf(hi.z,p[k].z));}V c=cn[ix[i]];cl=v(fminf(cl.x,c.x),fminf(cl.y,c.y),fminf(cl.z,c.z));ch=v(fmaxf(ch.x,c.x),fmaxf(ch.y,c.y),fmaxf(ch.z,c.z));}
 N q;q.lo=lo;q.hi=hi;q.s=s;q.n=n;q.l=q.r=-1;nd[id]=q; if(n<=4)return id;
 int bk=-1;float bc=1e30f,bp=0;V d=sub(ch,cl);
 for(int k=0;k<3;k++){float e=ax(d,k);if(e<1e-5f)continue;int B=12,cnt[12]={0};V bl[12],bh[12];for(int i=0;i<B;i++){bl[i]=v(1e9,1e9,1e9);bh[i]=v(-1e9,-1e9,-1e9);}
  for(int i=s;i<s+n;i++){int b=(ax(cn[ix[i]],k)-ax(cl,k))/e*B;if(b>=B)b=B-1;cnt[b]++;T*t=tr+ix[i];V p[3]={t->a,add(t->a,t->e1),add(t->a,t->e2)};for(int j=0;j<3;j++){bl[b]=v(fminf(bl[b].x,p[j].x),fminf(bl[b].y,p[j].y),fminf(bl[b].z,p[j].z));bh[b]=v(fmaxf(bh[b].x,p[j].x),fmaxf(bh[b].y,p[j].y),fmaxf(bh[b].z,p[j].z));}}
  for(int c=1;c<B;c++){float cost=0;for(int side=0;side<2;side++){V l=v(1e9,1e9,1e9),h=v(-1e9,-1e9,-1e9);int m=0;for(int b=side?c:0;b<(side?B:c);b++)if(cnt[b]){m+=cnt[b];l=v(fminf(l.x,bl[b].x),fminf(l.y,bl[b].y),fminf(l.z,bl[b].z));h=v(fmaxf(h.x,bh[b].x),fmaxf(h.y,bh[b].y),fmaxf(h.z,bh[b].z));}if(m){V z=sub(h,l);cost+=m*(z.x*z.y+z.y*z.z+z.z*z.x);}else cost+=1e28f;}
   if(cost<bc){bc=cost;bk=k;bp=ax(cl,k)+e*c/B;}}}
 if(bk<0)return id; int i=s,j=s+n-1;while(i<=j){if(ax(cn[ix[i]],bk)<bp)i++;else{int t=ix[i];ix[i]=ix[j];ix[j]=t;j--;}} int m=i-s;if(m==0||m==n)return id;
 int l=build(s,m),r=build(s+m,n-m);nd[id].l=l;nd[id].r=r;nd[id].n=0;return id;}
static inline float bx(N*q,V o,V i,float t){float a=(q->lo.x-o.x)*i.x,b=(q->hi.x-o.x)*i.x,c=(q->lo.y-o.y)*i.y,d=(q->hi.y-o.y)*i.y,e=(q->lo.z-o.z)*i.z,f=(q->hi.z-o.z)*i.z;
 float n=fmaxf(fmaxf(fminf(a,b),fminf(c,d)),fminf(e,f)),x=fminf(fminf(fmaxf(a,b),fmaxf(c,d)),fmaxf(e,f));return(x>=n&&x>0&&n<t)?n:1e30f;}
static int hit(V o,V d,float*tm,int any){V i=v(1/(d.x==0?1e-9f:d.x),1/(d.y==0?1e-9f:d.y),1/(d.z==0?1e-9f:d.z));int st[64],sp=0,best=-1;float t=*tm;st[sp++]=0;
 while(sp){N*q=nd+st[--sp];if(bx(q,o,i,t)>1e29f)continue;if(q->n){for(int k=q->s;k<q->s+q->n;k++){T*r=tr+ix[k];V p=cross(d,r->e2);float det=dot(r->e1,p);if(fabsf(det)<1e-12f)continue;float iv=1/det;V s=sub(o,r->a);float u=dot(s,p)*iv;if(u<0||u>1)continue;V Q=cross(s,r->e1);float w=dot(d,Q)*iv;if(w<0||u+w>1)continue;float tt=dot(r->e2,Q)*iv;if(tt>1e-4f&&tt<t){t=tt;best=ix[k];if(any)return best;}}}
  else{float a=bx(nd+q->l,o,i,t),b=bx(nd+q->r,o,i,t);if(a<b){if(b<1e29f)st[sp++]=q->r;if(a<1e29f)st[sp++]=q->l;}else{if(a<1e29f)st[sp++]=q->l;if(b<1e29f)st[sp++]=q->r;}}}
 *tm=t;return best;}
static V sky(V d){if(d.y<0)return gnd;float k=powf(d.y,.45f);V c=add(mul(skyH,1-k),mul(skyT,k));return c;}
static const float M0[3]={-.3f,-.1f,-.3f},H=.125f;static int D[3];static V*E0,*E1;static unsigned char*ok;
static V look(V p,V n){float g[3]={(p.x-M0[0])/H,(p.y-M0[1])/H,(p.z-M0[2])/H};int b[3];float f[3];for(int k=0;k<3;k++){if(g[k]<0||g[k]>D[k]-1)return v(-1,0,0);b[k]=(int)g[k];if(b[k]>D[k]-2)b[k]=D[k]-2;f[k]=g[k]-b[k];}
 V a=v(0,0,0),e=a;for(int q=0;q<8;q++){int i=b[0]+(q&1),j=b[1]+(q>>1&1),k=b[2]+(q>>2);float w=(q&1?f[0]:1-f[0])*(q>>1&1?f[1]:1-f[1])*(q>>2?f[2]:1-f[2]);int c=(k*D[1]+j)*D[0]+i;a=add(a,mul(E0[c],w));e=add(e,mul(E1[c],w));}return mul(a,fmaxf(.1f,1+dot(e,n)));}
/* a drum shade: bright cones up and down, a softer glow through the cloth */
static float shade(float up,float k){if(k>.5f)return 1;float t=fminf(1,fmaxf(0,(up-.62f)/.3f));t=t*t*(3-2*t);return .5f+1.15f*t;}
static V direct(V p,V n){V r=v(0,0,0);float c=dot(n,sunD);if(sunC.x>0&&c>0){float t=200;if(hit(p,sunD,&t,1)<0)r=add(r,mul(sunC,c));}
 for(int i=0;i<nl;i++){V d=sub(lp[i].p,p);float r2=dot(d,d);if(r2>64)continue;float l=sqrtf(r2);d=mul(d,1/l);c=dot(n,d);if(c<=0)continue;float t=l-.02f;if(hit(p,d,&t,1)>=0)continue;float up=fabsf(d.y);float I=shade(up,lp[i].k);r=add(r,mul(lp[i].c,I*c/fmaxf(r2,.02f)));}return r;}
static uint32_t rs(uint32_t*s){*s^=*s<<13;*s^=*s>>17;*s^=*s<<5;return*s;} static float rf(uint32_t*s){return(rs(s)>>8)*(1.f/16777216);}
static uint16_t half(float f){union{float f;uint32_t u;}x={f};int e=(int)(x.u>>23&255)-112;if(e<=0)return 0;if(e>30)return 0x7bff;return e<<10|(x.u>>13&1023);}
/* fill points buried in walls from their open neighbours */
static void spread(V*n0,V*n1,int n){unsigned char*o=malloc(n),*o2=malloc(n);memcpy(o,ok,n);for(int it=0;it<4;it++){memcpy(o2,o,n);for(int q=0;q<n;q++)if(!o[q]){int i=q%D[0],j=q/D[0]%D[1],k=q/D[0]/D[1];V s0=v(0,0,0),s1=s0;float w=0;int st[6][3]={{1,0,0},{-1,0,0},{0,1,0},{0,-1,0},{0,0,1},{0,0,-1}};for(int m=0;m<6;m++){int X=i+st[m][0],Y=j+st[m][1],Z=k+st[m][2];if(X<0||Y<0||Z<0||X>=D[0]||Y>=D[1]||Z>=D[2])continue;int r=(Z*D[1]+Y)*D[0]+X;if(o[r]){s0=add(s0,n0[r]);s1=add(s1,n1[r]);w++;}}if(w){n0[q]=mul(s0,1/w);n1[q]=mul(s1,.5f/w);o2[q]=1;}else n0[q]=n1[q]=v(0,0,0);}memcpy(o,o2,n);}free(o);free(o2);}
static float lum(V e){return .2126f*e.x+.7152f*e.y+.0722f*e.z;}
static void put(FILE*o,V*a,V*b,int n){for(int q=0;q<n;q++){uint16_t z[3]={half(a[q].x),half(a[q].y),half(a[q].z)};fwrite(z,2,3,o);}for(int q=0;q<n;q++){float*e=&b[q].x;unsigned char z[3];for(int k=0;k<3;k++)z[k]=(unsigned char)fminf(255,fmaxf(0,(e[k]+2)/4*255+.5f));fwrite(z,1,3,o);}}
int main(int c,char**a){FILE*f=fopen(a[1],"rb");int nt;float h[15];if(!fread(&nt,4,1,f)||!fread(&nl,4,1,f)||!fread(h,4,15,f))return 1;sunD=nrm(v(h[0],h[1],h[2]));sunC=v(h[3],h[4],h[5]);skyT=v(h[6],h[7],h[8]);skyH=v(h[9],h[10],h[11]);gnd=v(h[12],h[13],h[14]);
 tr=malloc(sizeof(T)*nt);nd=malloc(sizeof(N)*nt*2);ix=malloc(4*nt);cn=malloc(sizeof(V)*nt);lp=malloc(sizeof(L)*(nl+1));
 int keep=0;for(int i0=0;i0<nt;i0++){float q[15];if(!fread(q,4,15,f))return 1;int bad=0;for(int k=0;k<15;k++){union{float f;uint32_t u;}x={q[k]};if((x.u>>23&255)==255)bad=1;}V A=v(q[0],q[1],q[2]);V nn=cross(sub(v(q[3],q[4],q[5]),A),sub(v(q[6],q[7],q[8]),A));/* slivers (handles, slats' edges) don't change the light */if(bad||dot(nn,nn)<1.6e-9f)continue;int i=keep++;T*t=tr+i;t->a=v(q[0],q[1],q[2]);V b=v(q[3],q[4],q[5]),d=v(q[6],q[7],q[8]);t->e1=sub(b,t->a);t->e2=sub(d,t->a);t->n=nrm(cross(t->e1,t->e2));t->alb=v(q[9],q[10],q[11]);t->em=v(q[12],q[13],q[14]);cn[i]=mul(add(add(t->a,b),d),1/3.f);ix[i]=i;}nt=keep;
 for(int i=0;i<nl;i++){float q[7];if(!fread(q,4,7,f))return 1;lp[i].p=v(q[0],q[1],q[2]);lp[i].c=v(q[3],q[4],q[5]);lp[i].k=q[6];}
 build(0,nt);int R=atoi(a[3]),B=atoi(a[4]);D[0]=38;D[1]=43;D[2]=69;int n=D[0]*D[1]*D[2];E0=calloc(n,sizeof(V));E1=calloc(n,sizeof(V));ok=calloc(n,1);V*n0=malloc(n*sizeof(V)),*n1=malloc(n*sizeof(V));
 V*K0=calloc(n,sizeof(V)),*K1=calloc(n,sizeof(V)); /* light straight from the lamps, kept apart from the bounced light */
 V*dir=malloc(sizeof(V)*R);for(int i=0;i<R;i++){float y=1-2*(i+.5f)/R,r=sqrtf(1-y*y),p=i*2.39996323f;dir[i]=v(r*cosf(p),y,r*sinf(p));}
 int*hk=malloc(sizeof(int)*(size_t)n*R);float*ht=malloc(sizeof(float)*(size_t)n*R);V*hd=malloc(sizeof(V)*(size_t)n*R); /* the same rays every bounce: trace once, remember what they hit and its direct light */
 for(int b=0;b<B;b++){
 #pragma omp parallel for schedule(dynamic,64)
  for(int q=0;q<n;q++){if(b&&!ok[q])continue;{int Y=q/D[0]%D[1],Z=q/D[0]/D[1],X=q%D[0];if(X<1||X>D[0]-2||Z<0||Z>D[2]-1||Y<0)continue;}V p=v(M0[0]+(q%D[0])*H,M0[1]+(q/D[0]%D[1])*H,M0[2]+(q/D[0]/D[1])*H);uint32_t s=q*2654435761u+1;rs(&s);rs(&s);
   float u1=rf(&s),u2=rf(&s)*6.2831853f,u3=rf(&s)*6.2831853f;float A=sqrtf(1-u1),C=sqrtf(u1);float x=A*sinf(u2),y=A*cosf(u2),z=C*sinf(u3),w=C*cosf(u3);
   V sm=v(0,0,0),sd=sm;float sl=0;int back=0;
   for(int i=0;i<R;i++){V d=dir[i],qv=v(x,y,z);V t2=mul(cross(qv,d),2);d=add(add(d,mul(t2,w)),cross(qv,t2));size_t z=(size_t)q*R+i;float t=1e9;int k;if(!b){k=hit(p,d,&t,0);hk[z]=k;ht[z]=t;}else{k=hk[z];t=ht[z];}V Lr;
    if(k<0)Lr=sky(d);else{T*r=tr+k;V nn=r->n;if(dot(nn,d)>0){back++;nn=mul(nn,-1);}V hp=add(add(p,mul(d,t)),mul(nn,.004f));V e;if(!b)hd[z]=e=direct(hp,nn);else e=hd[z];V g=look(add(hp,mul(nn,.1f)),nn);if(g.x>=0)e=add(e,g);else e=add(e,mul(add(skyH,mul(gnd,1)),1.57f*(b?1:.6f)));Lr=add(had(r->alb,mul(e,1/3.14159265f)),r->em);}
    sm=add(sm,Lr);float l=.2126f*Lr.x+.7152f*Lr.y+.0722f*Lr.z;sl+=l;sd=add(sd,mul(d,l));}
   ok[q]=back<R*.28f; V e0=mul(sm,3.14159265f/R);V d0=mul(sd,2*3.14159265f/R);float le=sl*3.14159265f/R;
   if(!b){V e=v(0,0,0),dk=e;float lk=0;for(int i=0;i<nl;i++){V d=sub(lp[i].p,p);float r2=dot(d,d);if(r2>64)continue;float l=sqrtf(r2);d=mul(d,1/l);float t=l-.02f;if(hit(p,d,&t,1)>=0)continue;V k=mul(lp[i].c,shade(fabsf(d.y),lp[i].k)/fmaxf(r2,.09f)*.3f);e=add(e,k);float kl=lum(k);lk+=kl;dk=add(dk,mul(d,2*kl));}K0[q]=e;K1[q]=mul(dk,1/fmaxf(lk,1e-6f));}
   n0[q]=e0;V dd=mul(d0,1/fmaxf(le,1e-6f));float m=sqrtf(dot(dd,dd));if(m>1.9f)dd=mul(dd,1.9f/m);n1[q]=dd;}
  if(!b){int g=0;for(int q=0;q<n;q++)g+=ok[q];fprintf(stderr,"valid %d/%d tris %d\n",g,n,nt);}
  spread(n0,n1,n);
  memcpy(E0,n0,n*sizeof(V));memcpy(E1,n1,n*sizeof(V));}
 /* gentle denoise, only between open points */ for(int it=0;it<4;it++){memcpy(n0,E0,n*sizeof(V));for(int q=0;q<n;q++)if(ok[q]){int i=q%D[0],j=q/D[0]%D[1],k=q/D[0]/D[1];V s=mul(E0[q],1.5f),s1=mul(E1[q],1.5f);float w=1.5f,l0=E0[q].y+1e-4f;int st[6][3]={{1,0,0},{-1,0,0},{0,1,0},{0,-1,0},{0,0,1},{0,0,-1}};for(int m=0;m<6;m++){int X=i+st[m][0],Y=j+st[m][1],Z=k+st[m][2];if(X<0||Y<0||Z<0||X>=D[0]||Y>=D[1]||Z>=D[2])continue;int r=(Z*D[1]+Y)*D[0]+X;if(!ok[r])continue;float z=(E0[r].y+1e-4f)/l0;if(z>1.7f||z<.59f)continue;s=add(s,E0[r]);s1=add(s1,E1[r]);w++;}n0[q]=mul(s,1/w);n1[q]=mul(s1,1/w);}memcpy(E0,n0,n*sizeof(V));for(int q=0;q<n;q++)if(ok[q])E1[q]=n1[q];}
 /* two grids: everything, then (for the evening) bounced light only, for when the lamps near you are drawn live */
 spread(K0,K1,n);int two=c>5&&atoi(a[5]);FILE*o=fopen(a[2],"wb");uint16_t hdr[4]={D[0],D[1],D[2],two};fwrite(hdr,2,4,o);
 for(int q=0;q<n;q++){float x=lum(E0[q]),y=lum(K0[q]);n0[q]=add(E0[q],K0[q]);n1[q]=mul(add(mul(E1[q],x),mul(K1[q],y)),1/fmaxf(x+y,1e-6f));}
 put(o,n0,n1,n);if(two)put(o,E0,E1,n);fclose(o);
 float mx=0,av=0;for(int q=0;q<n;q++){av+=E0[q].y/n;if(E0[q].y>mx)mx=E0[q].y;}fprintf(stderr,"mean %.3f max %.3f\n",av,mx);return 0;}
