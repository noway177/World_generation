precision highp sampler2DArray;
precision highp sampler2DShadow;
precision highp int;
uniform sampler2DArray atlas;
uniform sampler2DArray details;
uniform sampler2DShadow shadowTex;
uniform samplerCube environment;
uniform sampler2D canopy;
uniform sampler2D bounce;
uniform sampler2D rings;
uniform mat4 sunVP;
uniform vec3 sun;
uniform float extent,wet,seed,shadowPitch;
uniform int mode;
uniform int pickId;
in vec3 wp;
in vec3 wn;
in float axial;
#ifdef GROUND
in vec4 work;
flat in int candidate;
int parcel(){
 if(candidate==0)return 0;
 vec2 a=texelFetch(rings,ivec2(35,candidate),0).xy;
 bool inside=false;
 for(int i=0;i<36;i++){
  vec2 b=texelFetch(rings,ivec2(i,candidate),0).xy;
  if((a.y>wp.z)!=(b.y>wp.z)&&wp.x<(b.x-a.x)*(wp.z-a.y)/(b.y-a.y)+a.x)inside=!inside;
  a=b;
 }
 return inside?candidate:0;
}
#else
in vec3 tint;
in vec2 coords;
#endif
layout(location=0) out vec4 rgb;
layout(location=1) out vec4 metric;
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
}
float fbm(vec2 x){
 return noise(x)*.49+noise(x*2.17-45.)*.29+noise(x*5.39+11.)*.15+noise(x*13.42)*.07;
}
float shade(vec3 n){
 vec4 sc=sunVP*vec4(wp+.012*n+.009*sun,1.);
 vec3 st=sc.xyz*.5+.5;
 if(max(abs(st.x-.5),abs(st.y-.5))>.499)return 1.;
 if(mode==5)return texture(shadowTex,st+vec3(0.,0.,-.000012));
 float a=0.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
  a+=texture(shadowTex,st+vec3(vec2(x,y)*shadowPitch,-.000012));
 }
 return a/9.;
}
// Nearby horizon sampled in the static, top-down bake, including slash and foliage.
vec3 skyLight(vec3 n){
 vec2 st=vec2(wp.x,-wp.z)/(2.*extent)+.5;
 float occ=0.;
 vec3 indirect=vec3(0.);
 for(int j=0;j<12;j++){
  float a=float(j)*2.4;
  float r=.048*exp2(float(j%4)*1.27);
  vec2 dir=vec2(cos(a),sin(a));
  vec2 tc=st+dir*r/(2.*extent);
  float dy=59.-texture(canopy,tc).r*119.-wp.y;
  vec3 l=normalize(vec3(r*dir.x,dy,-r*dir.y));
  float blockage=clamp(dot(n,l)-.12,0.,1.)*smoothstep(-.03,.055,dy);
  occ+=blockage;
  indirect+=texture(bounce,tc).rgb*blockage;
 }
 vec3 sky=mix(vec3(.32,.277,.19),vec3(.43,.505,.63),n.y*.5+.5);
 vec3 irradiance=textureLod(environment,normalize(n+vec3(.0,.25,.0)),6.0).rgb;
 sky=mix(sky,irradiance,.18*max(n.y,0.));
 return sky*(1.-.078*occ)+.032*indirect;
}
struct Soil {vec3 c;vec2 n;float rough;float ao;float h;};
Soil fetchMap(float i,vec2 uv){
 vec4 c=texture(atlas,vec3(uv,i));
 vec4 a=texture(details,vec3(uv,i));
 return Soil(pow(c.rgb,vec3(2.2)),a.rg*2.-1.,a.b,a.a,c.a);
}
Soil layer(Soil a,Soil b,float k){
 k=smoothstep(0.,1.,clamp(k+(b.h-a.h)*.41,0.,1.));
 return Soil(mix(a.c,b.c,k),mix(a.n,b.n,k),mix(a.rough,b.rough,k),mix(a.ao,b.ao,k),mix(a.h,b.h,k));
}
void main(){
 metric=vec4(0.);
 int id=0;
 #ifdef GROUND
 if(mode==2||mode==3)id=parcel();
 if(mode==3){if(id!=pickId)discard;rgb=vec4(float(id)/255.,0.,0.,1.);return;}
 #endif
 vec3 ng=normalize(wn);
 if(!gl_FrontFacing)ng=-ng;
 vec3 n=ng,base;
 float ao=1.,rough=.85;
 vec2 p=wp.xz+vec2(seed,seed*.17);
 #ifdef GROUND
 float broad=fbm(p*.12),patches=fbm(p*.74+32.),fine=fbm(p*3.33);
 vec2 uv=p+vec2(.19*noise(p*.63),.22*noise(p*.81+41.));
 float scar=work.x,track=work.y,groove=work.z;
 float mineral=clamp(.07+1.05*(patches-.5)+1.02*(broad-.5)+.91*(fine-.5)+.7*scar+.42*track,0.,1.);
 float moss=clamp((work.w-.48)*1.95+(fine-.5)*1.47+.14-.79*scar-.57*track,0.,1.);
 Soil litter=fetchMap(0.,uv/1.82);
 Soil earth=fetchMap(1.,(uv+3.74)/2.39);
 Soil sand=fetchMap(2.,uv/3.61);
 Soil green=fetchMap(3.,uv/2.88);
 sand.c*=vec3(1.20,1.19,1.21);
 green.c*=vec3(.28,.53,.18);
 Soil t=layer(layer(layer(litter,earth,clamp(.53+(fine-.5)*2.+.24*scar,0.,1.)),sand,mineral),green,moss);
 float ash=smoothstep(.4,.74,patches+noise(p*1.73)*.29-.13-scar*.05);
 float charred=smoothstep(.35,.67,fbm(p*.47+.1*noise(p*3.))-.15*scar-.11*track);
 t.c=mix(t.c,mix(t.c,vec3(dot(t.c,vec3(.3,.56,.14))),.82)*vec3(.96,1.,1.07),mix(.19,.86,ash)*(1.-moss));
 t.c*=mix(vec3(1.),vec3(.53,.43,.45),charred);
 t.c*=mix(.57,1.48,smoothstep(.22,.76,noise(p*6.1)*.41+fine*.35+noise(p*18.6)*.24));
 n=normalize(ng+vec3(t.n.x,0.,-t.n.y)*1.14);
 ao=mix(.24,1.,t.ao);
 base=t.c*(.61+.52*broad+.31*patches+.17*scar+.07*track-.27*groove)*mix(1.16,.85,wet);
 float oxidized=smoothstep(.21,.68,fbm(p*.84)+.12*noise(p*9.));
 base*=mix(vec3(1.),mix(vec3(.87,.98,1.09),vec3(1.32,1.06,.8),oxidized),scar);
 base=mix(base,base*vec3(1.59,1.56,1.54),track);
 rough=clamp(t.rough-.16*wet+.12*scar,.48,.99);
 #elif defined(ROCK)
 Soil t=fetchMap(5.,coords*.71);
 n=normalize(ng+vec3(t.n.x,0.,-t.n.y)*.42);
 base=mix(t.c,vec3(dot(t.c,vec3(.31,.55,.14))),.77)*tint*3.14;ao=t.ao;rough=t.rough;
 #elif defined(WOOD)
 Soil t=fetchMap(4.,coords);
 float grain=dot(t.c,vec3(.38,.5,.12));
 grain*=mix(.44,1.35,smoothstep(.16,.75,noise(p*2.)*.35+noise(wp.xy*14.)*.65));
 base=tint*(.236+grain*5.1);
 n=normalize(ng+vec3(t.n.x,t.n.y,t.n.y)*.27);
 rough=t.rough;ao=mix(.55,1.,t.ao);
 #else
 float vein=abs(coords.x-.5);
 float veins=abs(fract(8.*(coords.y-.59*vein)+.03*noise(wp.xz*450.))-.5);
 float blade=.84+.22*noise(wp.xz*97.)+.31*exp(-vein*48.)+.145*exp(-veins*8.);
 base=tint*blade*vec3(1.09,1.01,1.07);
 rough=.72;
 #endif
 if(mode==4){rgb=vec4(pow(base,vec3(1./2.2)),1.);return;}
 float cloud=smoothstep(.24,.64,fbm(p*.028+41.));
 float light=shade(ng)*mix(.4,.97,cloud);
 float nl=clamp(dot(n,sun),0.,1.);
 #ifdef LEAF
 nl=.16+.84*max(nl,-dot(n,sun)*.64);
 #endif
 if(mode==1){rgb=vec4(base*(.32+light*nl),1.);return;}
 if(mode==5){
  vec3 color=base*(vec3(.39,.45,.54)*ao+vec3(1.72,1.55,1.41)*light*nl)*vec3(1.83,1.73,2.11);
  vec3 mapped=color*(1.+color*.11)/(1.+color*.60);
  rgb=vec4(clamp((pow(max(vec3(0.),mapped),vec3(1./2.2))-.42)*1.34+.443,0.,1.),1.);
  return;
 }
 vec3 sky=skyLight(ng);
 vec3 view=normalize(cameraPosition-wp);
 vec3 h=normalize(view+sun);
 float nh=max(0.,dot(n,h)),nv=max(.001,dot(n,view));
 // GGX, Schlick Fresnel and Smith visibility.
 float a2=pow(max(rough,.38),4.),k=pow(rough+1.,2.)*.125;
 float D=a2/pow(nh*nh*(a2-1.)+1.,2.);
 float F=.026+.974*pow(1.-max(0.,dot(h,view)),5.);
 float spec=D*F/(4.*mix(nv,1.,k)*mix(nl,1.,k));
 vec3 linear=base*sky*ao+vec3(1.72,1.55,1.41)*light*nl*(base+spec)*mix(.6,1.,ao);
 linear*=vec3(1.83,1.73,2.11);
 linear*=mix(.86,1.065,cloud);
 vec3 mapped=linear*(1.+linear*.11)/(1.+linear*.60);
 vec3 outColor=pow(max(vec3(.0),mapped),vec3(1./2.2));
 outColor=clamp((outColor-.42)*1.34+.443,0.,1.);
 rgb=vec4(outColor,mode==2?float(id)/255.:1.);
 if(mode==2){
  uint b=floatBitsToUint(axial);
  metric=vec4(uvec4(b,b>>8,b>>16,b>>24)&uvec4(255u))/255.;
 }
}
