// A right-handed model in world units. +X forward, +Y up, +Z towards the camera.
// Geometry is batched by primitive. Each instance has its own affine transform and finish.
(()=>{
'use strict';
const $=id=>document.getElementById(id), cv=$('flight'), orb=$('orb'), audioButton=$('audio'),
 gl=cv.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true});
if(!gl)return;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const {sin,cos,sqrt,PI,exp,min,max,abs,hypot}=Math, tau=2*PI, sat=x=>max(0,min(1,x)),
 smooth=x=>sat(x)**2*(3-2*sat(x)), gaussian=(x,w)=>exp(-x*x/(w*w));
const program=gl.createProgram();
function shader(kind,src){
 const s=gl.createShader(kind);gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
 gl.attachShader(program,s)
}
const batches=[];
shader(gl.VERTEX_SHADER,`
uniform bool mirrorPass;
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec4 a;
layout(location=3) in vec4 b;
layout(location=4) in vec4 c;
layout(location=5) in vec4 tint;
layout(location=6) in vec2 taper;
uniform vec3 frame;
uniform float shadowSpan;
uniform vec3 origin;
uniform bool depthOnly;
uniform vec4 orbitGlass;
out vec3 N,P,Q,shadowPos;
out vec4 paint;
void main(){
 vec3 q=p;
 float d=mix(taper.x,taper.y,p.y*.5+.5);
 vec3 nn=n;
 if(tint.a==11.){
  vec2 delta=vec2((abs(p.z)-8.1)/4.3,(p.y-1.3)/3.2);
  float pad=exp(-dot(delta,delta))*smoothstep(3.,11.,p.x);
  float lift=pad*taper.y;
  q.xy+=vec2(1.08,1.17)*lift;
  nn.yz+=vec2(delta.y,delta.x*sign(p.z))*.46*lift;
 }else if(tint.a==12.){
  float forearm=smoothstep(-5.,13.,p.x-(p.y-23.)*.41);
  float bend=taper.y*forearm;
  mat2 rotate=mat2(cos(bend),sin(bend),-sin(bend),cos(bend));
  q.xy=vec2(8.,20.)+rotate*(p.xy-vec2(8.,20.));
  nn.xy=rotate*nn.xy;
 }else{
  q.xz*=d;
  nn.y+=(taper.x-taper.y)*.5*dot(p.xz,n.xz);
 }
 vec4 v=vec4(q,1.);
 P=vec3(dot(a,v),dot(b,v),dot(c,v));
 mat3 m=transpose(mat3(a.xyz,b.xyz,c.xyz));

 N=normalize(m*(nn/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
 if(taper.x<0.){
  float t=p.y,u=1.-t;
  vec3 A=a.xyz,B=vec3(a.w,b.xy),C=vec3(b.zw,c.x),D=c.yzw;
  vec3 T=normalize(u*u*(B-A)+2.*u*t*(C-B)+t*t*(D-C));
  vec3 side=normalize(vec3(-T.y,T.x,.00001));
  P=u*u*u*A+3.*u*u*t*B+3.*u*t*t*C+t*t*t*D;
  P+=side*p.x*max(.12,-taper.x*origin.z*(1.-t*.92));
  N=normalize(cross(T,side)+side*(p.x*.77));
 }

 paint=tint;
 if(tint.a==11.){
  float flush=exp(-pow(abs(abs(p.z)-8.5)*.24,2.)-pow(abs(p.y-1.6)*.28,2.))*smoothstep(3.,10.,p.x);
  paint=vec4(mix(tint.rgb,vec3(.91,.466,.37),flush*(.5+.24*taper.y)),10.);
 }else if(tint.a==12.)paint.a=4.;
 Q=taper.x<0.?vec3(p.y,p.x,-9999.):q*vec3(length(m[0]),length(m[1]),length(m[2]))/origin.z;
 vec3 L=normalize(vec3(-.46,1.,.58)),X=normalize(cross(vec3(0.,1.,0.),L)),Y=cross(L,X);
 vec3 r=(P-vec3(origin.xy,orbitGlass.w))/origin.z;
 shadowPos=vec3(dot(X,r),dot(Y,r),-dot(L,r))/vec3(shadowSpan,shadowSpan,550.);
 float w=frame.z-P.z;
 gl_Position=depthOnly?vec4(shadowPos,1.):vec4(2.*(P.xy*frame.z-orbitGlass.xy*P.z)/frame.xy,-P.z*(orbitGlass.z>0.? .36:1.),w);
 if(!depthOnly && orbitGlass.z>0.){
  float R=orbitGlass.z, k=R/frame.z;
  vec3 X=vec3(P.xy-orbitGlass.xy,P.z)/R;
  if(mirrorPass){
   // Find the specular point on a convex sphere. At polar angle b the
   // angle of incidence i equals atan(sin(b),cos(b)-R/F).
   // In the triangle centre / highlight / object: b+i-asin(sin(i)/r)=phi.
   float r=max(1.0001,length(X)),rho=length(X.xy);
   float phi=atan(rho,X.z);
   float b=phi/(1.+(1.-1./r)/(1.-k));
   for(int j=0;j<3;j++){
    float sn=sin(b),cs=cos(b);
    float d2=max(.01,1.+k*k-2.*k*cs);
    float q=sn*inversesqrt(d2)/r;
    float slope=1.+(1.-k*cs)/d2*(1.-(cs-k)*inversesqrt(d2)/r*inversesqrt(max(.0001,1.-q*q)));
    b=clamp(b-(b+atan(sn,cs-k)-asin(min(.999999,q))-phi)/max(1.,slope),0.,acos(k));
   }
   vec2 glassXY=orbitGlass.xy+X.xy/max(rho,.0001)*(R*sin(b)/(1.-k*cos(b)));
   gl_Position=vec4(2.*glassXY/frame.xy,.80+.12*min(1.,r-1.),1.);
  }else if(X.z<k){
   // Hollow concentric shell, air on both sides. Thickness .006 R, n=1.5.
   // b is the conserved ray impact parameter in R units. For the four
   // interfaces, evaluate the difference of the Snell angles at mid-wall.
   // Invert the projection at the actual depth rather than warping a quad.
   float invW=1./(1.-X.z*k);
   vec2 offset=X.xy*invW;
   float d2=dot(offset,offset);
   float b2=d2/(1.+k*k*d2);
   if(b2<1.){
    const float h=.006,n=1.5,m=1.-.5*h;
    float u=0.;
    for(int j=0;j<4;j++){
     float q2=b2*(1.-u)*(1.-u)/(1.-k*k*b2*(2.-u)*u);
     float dev=2.*h/m*(inversesqrt(max(.0001,m*m-q2))-inversesqrt(n*n*m*m-q2));
     float f=max(0.,k*q2-X.z)*dev*invW*inversesqrt(1.-k*k*q2);
     float v=f/(1.+f);
     u=j==0?v:.5*(u+v);
    }
    // Fade to the unrefracted exterior across the thin grazing band.
    gl_Position.xy-=2.*R*offset*u*smoothstep(0.,.063,1.-b2)*w/frame.xy;
   }
  }
 }
}`);
shader(gl.FRAGMENT_SHADER,`
in vec3 N,P,Q,shadowPos;
in vec4 paint;
uniform vec3 lamp,origin;
uniform bool mirrorPass;
uniform sampler2D plate;
uniform vec3 platePose;
uniform bool depthOnly;
uniform vec4 orbitGlass;
uniform highp sampler2DShadow shadowMap;
uniform highp sampler2D depthMap;
uniform vec3 frame;
uniform vec2 viewport;
uniform float shadowSpan;
uniform float alpha;
out vec4 frag;
float hash(vec3 p){
 p=fract(p*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yxz+33.33);
 return fract((p.x+p.y)*p.z);
}
float noise(vec3 p){
 vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
uniform vec3 rearLampPosition;
uniform vec3 otherBow, coachOrigin;
uniform mat3 toCoach, toPane[3];

// A ray crosses a tapered octagonal cage. The actual posts on the aft
// pendant sit half a bay further around than those on the bow pendants.
float opening(vec3 d,bool aft){
 float r=max(length(d.xz),.001),slope=d.y/r;
 float lip=aft?(d.y>0.?10.05:9.6):(d.y>0.?6.8:5.7);
 float height=aft?(d.y>0.?8.8:9.):6.;
 float cap=1.-smoothstep(height-1.6,height+1.55,abs(slope)*min(lip,r));
 vec2 q=abs(d.xz/r);
 // Distance from the ray to the nearest of the eight post axes.
 float side=min(min(q.x,q.y),abs(q.x-q.y)*.707107);
 if(aft)side=abs(.382683*max(q.x,q.y)-.92388*min(q.x,q.y));
 float radius=(aft?8.06:5.18)/max(.7,1.-slope*(aft?.04:.05833));
 float post=aft?.68:.37;
 float blur=post*(.55+1.35*smoothstep(radius,radius*6.,r));
 float bar=smoothstep(radius-.45,radius+.6,r)*(1.-smoothstep(post-blur,post+blur,radius*side));
 return cap*(1.-bar*mix(.84,.49,smoothstep(radius,radius*5.,r)));
}

// Segment tests in the sleigh's local coordinates. Intersect the raised
// end bulkhead, then test the two gathered sacks behind the rear coaming.
float blockedSack(vec3 a,vec3 ray,float z){
 vec3 radii=vec3(21.,32.,15.);
 vec3 p=(a-vec3(-71.,18.,z))/radii,v=ray/radii;
 float t=clamp(-dot(p,v)/max(dot(v,v),.001),0.,1.);
 return (1.-smoothstep(.76,1.08,length(p+t*v)))*(1.-smoothstep(.83,1.,t));
}
float hullPass(vec3 a,vec3 ray,bool aft){
 float signX=aft?-1.:1.,along=-signX*ray.x;
 if(along<.01)return 1.;
 // The end rises outwards with height. Use the same linear taper
 // and eighth-power corner section as coachContour, leaving the
 // thin lacquer relief and its raised trim on the illuminated side.
 float end=aft?98.5:84.5;
 float t=clamp((signX*a.x-end)/along,0.,1.);
 vec3 hit=a+ray*t;
 float level=clamp((hit.y+22.5)/(aft?64.:48.),0.,1.);
 float halfWidth=35.+3.*level+2.7*sin(3.141593*level);
 float z2=min(abs(hit.z)/halfWidth,1.);z2*=z2;
 float z8=z2*z2*z2*z2;
 float inset=(85.5+6.*level)*(1.-pow(max(.0001,1.-z8),.125));
 end-=(aft?8.:4.)*(1.-level)+inset;
 t=clamp((signX*a.x-end)/along,0.,1.);
 hit=a+ray*t;
 float k=max(0.,1.-inset/91.5);
 float crest=-4.+(aft?48.:32.*k)*k*k*k*k;
 float pen=1.1+min(3.,.048*along*(1.-t));
 float bulkhead=smoothstep(.9,4.2,along*(1.-t))
   *(1.-smoothstep(halfWidth-pen,halfWidth+pen,abs(hit.z)))
   *smoothstep(-26.-pen,-26.+pen,hit.y)*(1.-smoothstep(crest-pen,crest+pen,hit.y));
 float through=1.-bulkhead;
 if(aft&&along>45.)through*=(1.-blockedSack(a,ray,-16.))*(1.-blockedSack(a,ray,16.));
 return through;
}
vec3 localLamp(vec3 source,mat3 axes,bool aft,vec3 n,vec3 R,vec3 diffuse,vec3 spec,float power){
 vec3 ray=P-source,d=axes*ray;
 float dist2=dot(d,d);
 if(dist2>14400.)return vec3(0.);
 float openingWeight=opening(d,aft);
 if(openingWeight<=0.)return vec3(0.);
 float pass=openingWeight*hullPass(toCoach*(source-coachOrigin),toCoach*ray,aft);
 vec3 L=-ray*inversesqrt(max(dot(ray,ray),1e-8));
 float incidence=max(0.,dot(n,L));
 float falloff=(1.-smoothstep(aft?3600.:6400.,aft?9604.:14400.,dist2))/(1.+dist2/(aft?810.:775.));
 float highlight=pow(max(0.,dot(R,L)),min(power*.30,72.));
 vec3 radiance=aft?vec3(3.96,1.88,.55):vec3(3.54,1.75,.50);
 return radiance*pass*falloff*(diffuse*(.075+.98*incidence)+incidence*spec*highlight*1.14);
}
float contact(vec3 n){
 vec2 uv=gl_FragCoord.xy/viewport;
 float angle=0.,shadow=0.;
 vec2 axis=vec2(.707,.707);
 float s=origin.z*viewport.x/frame.x;
 for(int k=0;k<12;k++){
  axis=mat2(-.737,.675,-.675,-.737)*axis;
  float distance=(.47+float(k)*.49);
  vec2 stepPx=axis*max(1.3,s*distance);
  float z=texture(depthMap,uv+stepPx/viewport).r;
  float a=z*2.-1.;
  float dz=(-a*frame.z/((orbitGlass.z>0.?.36:1.)-a)-P.z)/origin.z;
  vec3 ray=vec3(stepPx/s,dz);
  shadow+=max(0.,dot(n,normalize(ray))-.17)*(1.-smoothstep(3.,16.,length(ray)));
 }
 return max(.26,exp(-shadow*.205));
}
vec3 sky(vec3 r){
 vec3 blue=mix(vec3(.016,.023,.04),vec3(.39,.55,.88),smoothstep(.0,.85,r.y));
 vec3 horizon=mix(blue,vec3(.30,.29,.26),1.-smoothstep(-.8,-.25,r.y));
 float streak=exp(-abs(r.y+.28+.048*sin(r.x*12.))*31.);
 float window=pow(max(0.,dot(r,normalize(vec3(-.25,.84,.42)))),26.);
 return horizon+streak*vec3(1.2,.9,.52)+vec3(3.1,3.8,4.7)*window;
}
void main(){
 if(depthOnly){frag=vec4(1.);return;}
 float transmission=1.,chord=0.;
 if(orbitGlass.z>0.){
  float radius=orbitGlass.z,k=radius/frame.z;
  vec2 hit=frame.xy*(gl_FragCoord.xy/viewport-.5)-orbitGlass.xy;
  float h2=dot(hit,hit)/(radius*radius);
  float inside=1.-h2*(1.-k*k);
  if(mirrorPass){
   // A dim first-surface reflection. Sort it behind the primary pass and
   // attenuate elevated forms before they can read as a second figure.
   vec3 X=vec3(P.xy-orbitGlass.xy,P.z)/radius;
   float gap=length(X)-1.;
   if(inside<=0.||X.z<k-.10||gap>.59||gap<-.02)discard;
   float mu=sqrt(inside/(1.+k*k*h2));
   float f=.138+.25*pow(1.-mu,3.);
   float a=f*smoothstep(.04,.27,mu)*smoothstep(k-.10,k+.13,X.z)*exp(-5.4*max(0.,gap));
   vec3 L=normalize(vec3(-.46,1.,.58));
   float glow=1./(1.+dot(lamp-P,lamp-P)/(600.*origin.z*origin.z));
   vec3 c=paint.rgb*(.55+.45*abs(dot(normalize(N),L)))+vec3(.035,.06,.10);
   c+=vec3(.7,.36,.09)*(glow+(round(paint.a)==2.?1.:0.));
   frag=vec4(c*a,a);return;
  }
  if(inside>0.){
   float closest=frame.z*h2*k*k/(1.+k*k*h2);
   if(P.z<closest){
    chord=sqrt(inside/(1.+k*k*h2));
    vec2 uv=vec2(.5,.4576)+mat2(platePose.x,-platePose.y,platePose.y,platePose.x)*vec2(hit.x,-hit.y);
    // Guard the base, the body of the building and any unavailable plate.
    if(uv.y>=.5||platePose.z<.5&&uv.y>.228)discard;
    vec2 st=uv*vec2(1.,2.);
    vec3 plateRGB=texture(plate,st).rgb;
    float luma=dot(plateRGB,vec3(.25,.62,.13));
    // The central tower and rooftops are bright against dark sky. Close
    // dark bands only BETWEEN bright pieces, not above the silhouette.
    // Avoid classifying the blue specular rim as masonry.
    float dx=abs(uv.x-.5);
    float roof=texture(plate,st-vec2(0.,.012)).g;
    float below=texture(plate,st+vec2(0.,.012)).g;
    float support=min(max(roof,texture(plate,st-vec2(0.,.024)).g),
                      max(below,texture(plate,st+vec2(0.,.024)).g));
    if(uv.y>.228 && dx<.215){
     float structure=max(luma,support*.83);
     if(dx<.15 && uv.y<.348 && structure>.218)discard;
     if(uv.y>=.318){
      float top=max(roof,texture(plate,st-vec2(0.,.058)).g);
      if(structure>.222||top>.37||uv.y>.393&&dx<.154)discard;
     }
    }
    float sheen=smoothstep(.31,.95,luma);
    float path=length(vec3(P.xy-orbitGlass.xy,P.z))/radius;
    transmission=(.88-.105*chord)*(.40+.60*smoothstep(.0,.45,chord))*(1.-.98*sheen);
    transmission*=1.-.14*smoothstep(1.,2.8,path);
    // Let the amber panes retain their warmth behind clear glass. The
    // building guard above still masks them before this pass.
    if(round(paint.a)==7.){
     float pane=(.72+.095*smoothstep(.04,.55,chord))*(1.-.98*sheen);
     transmission=mix(1.,pane,smoothstep(0.,.068,inside));
    }
    if(transmission<.023)discard;
   }else if(length(vec3(P.xy-orbitGlass.xy,P.z))<radius)discard;
  }
 }
 vec3 n=normalize(N),l=normalize(vec3(-.46,1.,.58)),v=normalize(vec3(-P.xy,frame.z-P.z));
 vec3 albedo=pow(paint.rgb,vec3(2.2));
 float metal=float(round(paint.a)==1.),fur=float(round(paint.a)==3.),cloth=float(round(paint.a)==4.),wood=float(round(paint.a)==5.);
 float leather=float(round(paint.a)==6.),glass=float(round(paint.a)==7.),snow=float(round(paint.a)==8.),eye=float(round(paint.a)==9.),skin=float(round(paint.a)==10.);
 float grain=noise(Q*vec3(3.3,4.,3.6))-.5;
 float fiber=noise(Q*vec3(4.5,.57,4.5)+vec3(sin(Q.y*.53+Q.x*.13),0.,0.))-.5;
 float velvet=noise(Q*1.1)-.5;
 float weave=sin(Q.y*9.+velvet)*cos(Q.x*9.+Q.z*8.)*.078;
 float patina=noise(Q*.23)-.5;
 float growth=sin(Q.y*7.+sin(Q.x*.21)*.8+velvet*1.3);
 albedo*=1.+fur*(.29*fiber+.19*grain+.2*patina)+cloth*(weave+.35*grain+.23*velvet)+wood*(growth*.085+.42*patina)+leather*(.23*grain+.22*patina)+metal*(.18*patina+.11*grain);
 n=normalize(n+vec3(fiber,grain,velvet)*(.24*fur+.14*cloth+.09*leather+.043*metal+.025*skin));
 float face=max(0.,dot(n,l));
 vec3 st=shadowPos*.5+.5;
 st.z-=(.00028+.00155*(1.-face))*shadowSpan/410.;
 float vis=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  vis+=texture(shadowMap,st+vec3(float(i)*.00064,float(j)*.00064,0.))/9.;
 }
 if(max(abs(shadowPos.x),abs(shadowPos.y))>.996)vis=1.;
 float ao=contact(n);
 float nv=clamp(dot(n,v),0.,1.);
 float wrap=.24*skin+.39*fur+.09*cloth;
 float direct=max(0.,dot(n,l)+wrap)/(1.+wrap);
 float rim=max(0.,dot(n,normalize(vec3(.59,.43,-.65))));
 vec3 skyFill=mix(vec3(.10,.112,.156),vec3(.32,.44,.67),n.y*.5+.5);
 vec3 light=skyFill*ao+vec3(.91,.957,1.08)*vis*direct+vec3(.36,.52,.76)*rim*ao;
 vec3 color=albedo*light*mix(.68,1.,ao);
 color+=skin*albedo*vec3(.34,.098,.047)*(.5+direct)*(1.-.6*vis);
 float rough=.64-.4*metal-.24*leather-.35*wood-.51*eye-.51*glass+.04*grain;
 float power=clamp(2./pow(rough,4.)-2.,4.,380.);
 vec3 R=reflect(-v,n);
 float edge=pow(1.-nv,4.);
 vec3 spec=mix(vec3(.022+.046*leather+.041*wood+.117*eye),albedo,metal);
 vec3 fresnel=mix(spec,vec3(1.),edge*(1.-.94*fur));
 float h=max(0.,dot(n,normalize(l+v)));
 vec3 reflection=sky(R)*fresnel*(.32+.7*metal+.36*eye+.37*wood+.21*leather)*ao;
 color=mix(color,color*.23,metal)+reflection;
 color+=vis*pow(h,power)*(.048+.043*power)*fresnel*face;
 color+=vec3(.35,.47,.68)*pow(1.-nv,2.4)*(rim+.1)*(.32*fur+.38*cloth)*ao;
 if(glass<.5&&lamp.x>-9000.){
  float x=(toCoach*(P-coachOrigin)).x;
  vec3 diffuse=albedo*mix(.68,1.,ao)*mix(1.,.23,metal);
  if(x> -26.&&x<236.)color+=localLamp(lamp,toPane[0],false,n,R,diffuse,fresnel,power)
        +localLamp(otherBow,toPane[1],false,n,R,diffuse,fresnel,power);
  else if(x< -26.&&x> -251.)color+=localLamp(rearLampPosition,toPane[2],true,n,R,diffuse,fresnel,power);
 }
 color+=snow*vec3(.11,.16,.25)*ao;
 if(round(paint.a)==2.)color=paint.rgb*vec3(3.9,3.1,1.9);
 vec3 mapped=color*(2.03*color+.13)/(color*(2.27*color+.61)+.14);
 color=mix(color/(1.+.5*color),mapped,.44);
 // Restrict the luminous core to actual glass fragments. Keep headroom
 // at the centre, with amber falloff at the two rims and grazing angles.
 if(glass>.5){
  vec3 a=toPane[0]*(P-lamp),b=toPane[1]*(P-otherBow),c=toPane[2]*(P-rearLampPosition);
  bool aft=dot(c,c)<265.;
  vec3 d=aft?c:(dot(a,a)<dot(b,b)?a:b);
  float paneHeight=abs(d.y)/(aft?9.:6.);
  float core=(1.-.78*smoothstep(.16,1.,paneHeight))*(.25+.75*nv);
  if(aft&&d.y< -11.)core=.24*nv;
  vec3 tint=aft?mix(vec3(.991,.832,.309),vec3(.998,.982,.584),core)
               :mix(vec3(.988,.66,.193),vec3(.998,.868,.398),core);
  color=tint+vec3(0.,.022,.028)*fresnel;
 }
 float coverage=alpha*transmission;
 if(Q.z < -9900.){
  coverage*=.79*(1.-.74*smoothstep(.35,1.,abs(Q.y)))*(1.-smoothstep(.59,1.,Q.x));
  color=mix(color,albedo*vec3(.76,.79,.83),.35*fur);
 }
 if(chord>0.)color=mix(color,color*vec3(.81,.93,1.)+vec3(.022,.036,.059),chord*(1.-.76*glass));
 frag=vec4(pow(clamp(color,0.,1.),vec3(.45455))*coverage,coverage);
}

`);
gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
const uni=k=>gl.getUniformLocation(program,k),uFrame=uni('frame'),uLamp=uni('lamp'),uAlpha=uni('alpha'),uOrigin=uni('origin'),uDepth=uni('depthOnly');
const map=gl.createTexture(),fb=gl.createFramebuffer(),resolution=innerWidth<740?1024:2048;
gl.bindTexture(gl.TEXTURE_2D,map);
gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,resolution,resolution);
for(const [field,value] of [[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,field,value);
gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,map,0);
gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
const occ=gl.createTexture(),ofb=gl.createFramebuffer(),uViewport=uni('viewport'),uSpan=uni('shadowSpan');
gl.uniform1i(uni('depthMap'),1);
gl.activeTexture(gl.TEXTURE1);
gl.bindTexture(gl.TEXTURE_2D,occ);
for(const [field,value] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,field,value);
gl.bindFramebuffer(gl.FRAMEBUFFER,ofb);
gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,occ,0);
gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
let rw=0,rh=0;
// The same-origin Unreal plate is opaque RGB. Sample the displayed frame,
// not the requested angle (spin previews can trail it by several degrees).
const mirrorFlag=uni('mirrorPass'),platePose=uni('platePose'),plateTexture=gl.createTexture();
gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,plateTexture);
for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,768,384);
gl.uniform1i(uni('plate'),2);gl.activeTexture(gl.TEXTURE0);
let plateStamp=null,plateBlocked=false;
const plateCanvas=document.createElement('canvas');
plateCanvas.width=768;plateCanvas.height=384;
const plateCtx=plateCanvas.getContext('2d',{alpha:false});
function refreshPlate(pose,diameter){
 const canvas=$('castle'),first=$('first'),poster=first&&!first.hidden;
 const src=poster?first:canvas;
 const key=poster?'first':typeof stamp==='string'&&stamp?stamp+(typeof shown==='number'?'/'+shown:''):'';
 if(src&&key&&key!==plateStamp&&!plateBlocked){
  const w=poster?first.naturalWidth:canvas.width;
  if(w)try{
   plateCtx.drawImage(src,0,0,w,w*.5,0,0,768,384);
   gl.activeTexture(gl.TEXTURE2);
   // upload once per displayed view, never per stationary frame
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,plateCanvas);
   plateStamp=key
  }catch(e){plateBlocked=true}
 }
 gl.uniform3f(platePose,pose.a/diameter,pose.b/diameter,plateStamp&&!plateBlocked?1:0)
}
// Fixed Bank.raw coordinates in globe radii. Use after bank.js has loaded.
// Interleaved XYZ / material, unindexed, two-sided. Build once per scene.
function castleProxy(){
 const out=new Float32Array(12*100000);
 let size=0;
 function tri(a,b,c,kind){
  for(const p of [a,b,c]){
   out[size++]=p[0];out[size++]=p[1];out[size++]=p[2];out[size++]=kind;
  }
 }
 const N=bankSize,step=2/N,grid=Array.from(bankHeight,(v,i)=>[
  ((i%N)+.5)*step-1,(Math.floor(i/N)+.5)*step-1,.005*v-.5
 ]);
 function ground(a,b,c){
  const high=Math.max(a[2],b[2],c[2]),low=Math.min(a[2],b[2],c[2]);
  const x=a[0],y=a[1];
  const tower=high>.305||(high>.135&&(x-.47)**2+(y-.115)**2<.003);
  const kind=tower?5:high-low>.043?2:high<-.091||high<-.048&&x<.11&&x>-.18&&y>-.17&&y<.18?1:3;
  tri(a,b,c,kind)
 }
 for(let j=0;j<N-1;j++)for(let i=0;i<N-1;i++){
  const k=j*N+i,a=grid[k],b=grid[k+1],c=grid[k+N],d=grid[k+N+1];
  if(a[0]*a[0]+a[1]*a[1]>.965**2)continue;
  if(Math.abs(a[2]-d[2])<Math.abs(b[2]-c[2])){ground(a,b,d);ground(a,d,c)}
  else{ground(a,b,c);ground(d,c,b)}
 }
 // Visual hull of textured canopies from multiple views, 0.03 R lattice.
 // Each record is z,y,start,end. Empty space below each crown is preserved.
 const runs=atob('AREMDQESDA0BGQ0PARoLDwEbCg8BHAkQAR0JEAEeCBABHwgQASAIEAEhCBABIggQASMIEAEkBxABJQcQASYHEAEnBxABKAcQASkHEAEqBw8BKwcPASwHEAEtBxABLggRAS8IEQEwCREBMQoRATINEQEzLDIBNCwyATUtLwIPDQ4CEAwOAhELDgISCw4CEwsPAhQLDwIVDA8CGQ0QAhoLEAIbChECHAkRAh0JEQIeCBECHwgRAiAIEQIhCBECIgcRAiMHEQIkBxECJQcRAiYHEQInBxECKAcRAikHEAIqBxACKwcQAiwHEQItBxECLgcRAi8IEgIwCBICMQoSAjEvMgIyDRECMiozAjMnMwI0JzMCNSwyAjYtMAMODQ8DDwwPAxALDwMRCg8DEgoQAxMKEAMUChADFQoQAxYLEAMYDxEDGQwRAxoKEQMbCRIDHAkSAx0IEgMeCBIDHwgSAyAIEgMhCBIDIggSAyMHEgMkBxIDJQcSAyYHEgMnBxIDKAcSAykHEQMqBxEDKwcSAywHEgMtBxMDLTAyAy4HEwMuMDIDLwgTAy8vMgMwCBMDMCorAzAuMgMxChMDMSgzAzINEgMyJjQDMyU0AzQmMwM1KDIDNisxBAsQEQQMDxEEDQ8RBA4MEAQPCxAEEAoQBBEKEAQSCRAEEwkRBBQJEQQVCREEFgkRBBcKEQQYCxIEGQoSBBoJEwQbCRMEHAkTBB0IEwQeCBMEHwgTBCAIEwQhCBMEIggTBCMIEwQkCBMEJQgTBCYIEwQnCBMEKAgSBCkIEgQqBxMEKwcTBCsvMgQsBxQELC8zBC0HFAQtLzMELggVBC4sMwQvCBUELygzBDAJFwQwJzMEMQoUBDEVGQQxJjMEMgwSBDIVGAQyJDMEMyU0BDQmNAQ1JzMENioxBQsPEwUMDhMFDQ0SBQ4MEgUPCxIFEAoSBREJEQUSCREFEwkSBRQJEgUVCRIFFgkTBRcJEgUYChIFGQoSBRoJEwUbCRMFHAkTBR0JEwUeCRMFHwgTBSAIEwUhCBMFIggTBSMIEwUjNjcFJAkTBSQ2NwUlCRMFJTY3BSYJEwUmNjcFJwkTBSgJEwUoOjsFKQkTBSk5OwUqCRMFKjAxBSsJFAUrLjIFLAkUBSwsMgUtCRQFLSsyBS4JFAUuKjIFLwkUBS8nMgUwCxQFMBYYBTAmMwUxDBMFMRcZBTEmMwUyDRIFMiUzBTMlMwU0JjMFNSgzBTYqMgYKEBQGCw4UBgwNFAYNDBQGDgsUBg8LFAYQChMGEQoTBhIJEwYTCRQGFAkUBhUJFAYWCRMGFwkTBhgKEgYZChEGGgkQBhsJEgYcCRIGHQkSBh4JEgYfCRIGIAkSBiEJEgYiCRIGIwkSBiM1OAYkCRIGJDU4BiQ5OgYlCRIGJTU8BiYJEgYmNTwGJwoSBic2PAYoChIGKDc8BikKEgYpODwGKgoSBiowMQYqOTwGKwoSBisuMgYsCxIGLCwyBi0LEgYtKjIGLgsSBi4qMgYvDBIGLygyBjAMEgYwFxgGMCcyBjEOEgYxFxkGMSczBjIPEQYyKDMGMygzBjQoMwY1KTMGNisxBwYbHgcHGx4HCREUBwoPFQcLDhUHCyksBwwNFQcMKSwHDQwWBw0rMAcODBYHDi0wBw8LFgcPLjAHEAoXBxAvMAcRChYHEgoVBxMKFQcUCRUHFQkUBxYJEwcXCRMHGAkSBxkKEQcaCg8HGwkOBxwJDwcdCRAHHgoQBx8KEQcgCREHIQkRByIKEAcjChAHIzU5ByQLEAckNTsHJQsQByU1PAcmCxAHJjU9BycLEAcnNj0HKAsQByg2PQcpDBAHKTc9ByoMEQcqOD4HKwwRBysuMQcrOT0HLA0RBywsMgctDhEHLSoyBy4OEAcuKjEHLw8QBy8oMQcwFxgHMCgxBzEXGAcxKDEHMikyBzMqMgc0KjIHNSsxCAUcHggGGx8IBxwfCAkREwgJKS4ICg8UCAooMQgLDhQICycyCAwNFQgMJzIIDQwVCA0nMwgODBYIDiY0CA8LFggPJTYIEAsXCBAlNwgRChcIESU4CBIKFQgSKDcIEwoVCBMtNggUChUIFCgpCBQvNQgVChQIFSosCBUwNggWChMIFiotCBYxNggXCRMIFyovCBcxNggYCRIIGCwvCBgxNggZChAIGS4wCBkyOAgaCg8IGjI4CBsLDggbNDUIHAoNCB0KDQgeCgwIIQoMCCIKDAgjCw0IIzY7CCQMDQgkNTwIJQwNCCU1PQgmNT0IJzU9CCg2PggpNj4IKjc+CCsuLwgrOD0ILCwyCCw5PAgtKzMILiowCC8pMAgwKTAIMSkwCDIqMAgzKzAINC0vCQUcHgkGHB8JBxwfCQkoMQkKJzMJCw8TCQsnNAkMDhQJDCczCQ0NFAkNJzQJDgwUCQ4mNgkPDBUJDyU3CRALFQkQJTgJEQsVCRElOQkSCxQJEigqCRIsOgkTChQJEygqCRMtOgkUChQJFCgqCRQuOwkVChQJFSorCRUuOwkWChMJFiotCRYvOwkXChMJFyo7CRgKEQkYKzoJGQoPCRkvOQkaCwwJGjE5CRsyOAkcNDUJIzc4CSQ2OwklNTwJJjU9CSc1PgkoNj4JKTc+CSo4PgkrOT0JLDk8CS0vMgktMzQJLiwwCS4zNAkvLC8JMCsvCTEsLQoILC4KCSgyCgonNAoLJjUKDCY2Cg0OEgoNJjcKDg0TCg4mOAoPDBMKDyU5ChAMEwoQJTkKEQsUChEnKAoRKjoKEgsUChIoKQoSLDoKEwsUChMsOwoUCxMKFC07ChUKEwoVLjwKFgoTChYuPAoXChIKFy08ChgLEAoYKywKGC47ChkuOgoaLzoKGzA5ChwyNwokODoKJTc8CiY3PQonNz0KKDc+Cik4PgoqOT0KKzk9CwgsLwsJKjMLCic0CwsmNgsMJjcLDSY4Cw4mOQsPDxELDyY6CxAOEQsQJzoLEQ0SCxEpOgsSDBILEis7CxMMEgsTKzsLFAsSCxQsOwsVCxILFS08CxYLEgsWLTwLFw4PCxctPAsYLjsLGS87CxovOgsbMDkLHDI4Cyc6PAsoOT0LKTk8Cyo6PAwILDAMCSo0DAooNQwLJzYMDCY3DA0mOAwOJjkMDyc6DBAnOgwRKDsMEik7DBMqOwwULDwMFSw8DBYsPAwXLTwMGC87DBkwOwwaMToMGzI6DBw4OQ0ILDANCSkzDQooNQ0LJjYNDCY3DQ0mOA0OJjkNDyY6DRAmOg0RJzsNEig7DRMqOw0ULDsNFS08DRYuPA0XLzsNGDE7DRkzOg0aNDoOCSkxDgomNA4LJjYODCY3Dg0mOA4OJjkODyY6DhAmMA4QMjoOEScvDhEyOg4SKC4OEjE7DhMrLQ4TMTsOFDE7DhUyOw4WMjsOFzI7DhgzOg4ZNzkPCSkuDwonMQ8LJjIPDCY2Dw0mNw8OJjEPDjQ4Dw8nLw8PNDkPECcuDxAzOg8RKC0PETM6DxIqKw8SMzoPEzI7DxQyOw8VMzsPFjM6Dxc0OhAKKS0QCyguEAwnLhANJy4QDictEA8oLBAPNjgQEDU5EBE1ORASNDoQEzM6EBQzORAVMzkQFjQ5');
 const W=67,H=67,D=21,S=W*H,bits=new Uint8Array(S*D);
 for(let i=0;i<runs.length;i+=4){
  const off=runs.charCodeAt(i)*S+runs.charCodeAt(i+1)*W;
  bits.fill(1,off+runs.charCodeAt(i+2),off+runs.charCodeAt(i+3))
 }
 const cells=new Array(bits.length),dirs=[1,W,S];
 // Dual grid: one vertex at the mean of the crossing edge midpoints.
 for(let z=0;z<D-1;z++)for(let y=0;y<H-1;y++)for(let x=0;x<W-1;x++){
  const i=x+y*W+z*S;
  const sum=bits[i]+bits[i+1]+bits[i+W]+bits[i+W+1]+bits[i+S]+bits[i+S+1]+bits[i+S+W]+bits[i+S+W+1];
  if(!sum||sum===8)continue;
  let sx=0,sy=0,sz=0,n=0;
  for(let corner=0;corner<8;corner++){
   const a=corner&1,b=(corner>>1)&1,c=corner>>2,k=i+a+b*W+c*S;
   if(!a&&bits[k]!==bits[k+1]){sx+=.5;sy+=b;sz+=c;n++}
   if(!b&&bits[k]!==bits[k+W]){sx+=a;sy+=.5;sz+=c;n++}
   if(!c&&bits[k]!==bits[k+S]){sx+=a;sy+=b;sz+=.5;n++}
  }
  cells[i]=[-.995+.03*(x+sx/n),-.995+.03*(y+sy/n),-.32+.03*(z+sz/n)];
  for(let axis=0;axis<3;axis++){
   if(bits[i]===bits[i+dirs[axis]])continue;
   const u=dirs[(axis+1)%3],v=dirs[(axis+2)%3];
   const p=cells[i],q=cells[i-u],r=cells[i-u-v],s=cells[i-v];
   if(bits[i]){tri(p,q,r,4);tri(p,r,s,4)}else{tri(p,s,r,4);tri(p,r,q,4)}
  }
 }
 // Sparse trunk cores reach from the ground to the thickest crown sections.
 const stems=[0.265, -0.635, -0.152, 0.025, 0.595, -0.455, -0.147, 0.04, -0.605, -0.425, -0.362, -0.125, -0.635, -0.185, -0.417, -0.185, -0.665, 0.025, -0.437, -0.185, 0.745, 0.205, -0.242, -0.08, 0.385, 0.535, -0.342, -0.185];
 for(let i=0;i<stems.length;i+=4){
  const point=(k,h)=>[stems[i]+(.009-.004*h)*Math.cos(k*Math.PI/3),stems[i+1]+(.009-.004*h)*Math.sin(k*Math.PI/3),stems[i+2+h]];
  for(let j=0;j<6;j++){
   const a=point(j,0),b=point(j+1,0),c=point(j,1),d=point(j+1,1);
   tri(a,b,c,4);tri(d,c,b,4)
  }
 }
 if(size>out.length)throw Error('castleProxy capacity');
 const f=.37646,dist=3.46,focal=f*dist;
 function toView(shown){
  const a=Math.atan2(-84,117)-shown*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  // Off-axis principal point. After projection use u=.5+X/w, v=.4576-Y/w.
  const col=(x,y,z,t)=>{
   const right=c*x+s*y,front=-s*x+c*y,h=z+.105*t;
   const d=.965926*front+.258819*h,up=.965926*h-.258819*front;
   return [f*right,f*up-.0424*(t-d/dist),f*d,t]
  };
  return new Float32Array([...col(1,0,0,0),...col(0,1,0,0),...col(0,0,1,0),...col(0,0,0,1)])
 }
 return {vertices:out.subarray(0,size),toView,focal}
}

// The glass mask only needs the upper hemisphere. Use a separate, tightly
// cropped copy of the active view for the castle down to the lower roofs.
const townMap=gl.createTexture(),townCanvas=document.createElement('canvas');
townCanvas.width=768;townCanvas.height=512;
const townCtx=townCanvas.getContext('2d',{alpha:false});
gl.activeTexture(gl.TEXTURE3);
gl.bindTexture(gl.TEXTURE_2D,townMap);
for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
for(const axis of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,axis,gl.LINEAR);
gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,768,512);
gl.activeTexture(gl.TEXTURE0);
let townView='',townBlocked=false;
function townReady(){
 if(townBlocked||plateBlocked||!plateStamp)return false;
 if(townView===plateStamp)return true;
 const poster=$('first'),image=poster.hidden?$('castle'):poster;
 const w=image===poster?image.naturalWidth:image.width;
 if(!w)return false;
 try{
  townCtx.drawImage(image,.11*w,.222*w,.78*w,.52*w,0,0,768,512);
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,townMap);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,townCanvas);
  townView=plateStamp;
 }catch(e){townBlocked=true;return false}
 finally{gl.activeTexture(gl.TEXTURE0)}
 return true
}
// The snow bank is fixed. Only the displayed camera, never the requested
// frame or a separately interpolated angle, defines this projection.
const wash=(()=>{
 const mapW=768,mapH=512,shadeSize=768;
 let terrain,segments=0;
 const vecProgram=(vs,fs)=>{
  const p=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
   const shader=gl.createShader(type);
   gl.shaderSource(shader,'#version 300 es\nprecision highp float;\n'+src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(p,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const loc={};
  return {p,u:k=>loc[k]||(loc[k]=gl.getUniformLocation(p,k))}
 };
 const coord=`
 uniform vec3 light;
 uniform mat3 lampBasis;
 const float spread=1.36,nearS=.055,C=3.6/(3.6-nearS);
 vec4 lampClip(vec3 site){
  vec3 q=lampBasis*(site-light);
  return vec4(q.xy/spread,(2.*C-1.)*q.z-2.*C*nearS,q.z);
 }
 `;
 const shadow=vecProgram(coord+`
 layout(location=0) in vec4 vertex;
 void main(){gl_Position=lampClip(vertex.xyz);}`,`void main(){}`);
 const receivers=vecProgram(`
 layout(location=0) in vec4 vertex;
 uniform vec2 axes;
 out vec3 site;
 flat out float kind;
 void main(){
  site=vertex.xyz;kind=vertex.w;
  float x=dot(axes,site.xy),y=dot(vec2(-axes.y,axes.x),site.xy);
  float z=site.z+.105;
  float depth=.965926*y+.258819*z,up=.965926*z-.258819*y;
  float w=1.-depth/3.46;
  vec2 clip=vec2(.37646*x,-.37646*up+.018*w)/vec2(.39,.26);
  gl_Position=vec4(clip,-.6*depth,w);
 }`,coord+`
 in vec3 site;
 flat in float kind;
 uniform vec3 eye;
 uniform highp sampler2DShadow canopy;
 uniform vec4 glassBounce; uniform vec2 arrival;
 out vec4 result;
 const vec2 disk[12]=vec2[](vec2(.08,.14),vec2(-.34,.08),vec2(.25,-.36),vec2(.29,.44),
  vec2(-.56,-.27),vec2(.64,-.08),vec2(-.3,.63),vec2(-.18,-.76),vec2(.68,.53),
  vec2(-.90,.21),vec2(.49,-.80),vec2(.05,.97));
 float visibility(vec3 n,float incidence){
  vec3 D=site-light;
  vec3 q=lampBasis*D;
  if(q.z<=nearS)return 0.;
  vec2 uv=.5+.5*q.xy/(q.z*spread);
  if(max(abs(uv.x-.5),abs(uv.y-.5))>.493)return 0.;
  // Stable disk in lamp space. Offset depth along the receiver plane for
  // every comparison, so the far edge of a sloped roof does not shadow itself.
  vec3 N=lampBasis*n;
  float slope=dot(q,N);
  vec2 plane=-N.xy*(2.*spread*q.z*q.z)/min(-.08,slope);
  float bias=.0028+.0025*q.z+.002*(1.-incidence);
  float blur=.0040+.0034*smoothstep(.22,1.35,q.z);
  float sum=0.;
  for(int j=0;j<12;j++){
   vec2 offset=disk[j]*blur;
   float d=max(.06,q.z+clamp(dot(offset,plane),-.045,.045)-bias);
   sum+=texture(canopy,vec3(uv+offset,C*(1.-nearS/d)));
  }
  return sum/12.;
 }
 void main(){
  vec3 normal=normalize(cross(dFdx(site),dFdy(site)));
  if(dot(normal,eye-site)<0.)normal=-normal;
  vec3 L=light-site;
  vec3 wi=normalize(L);
  float incidence=max(0.,dot(wi,normal));
  float tree=1.-smoothstep(.15,.55,abs(kind-4.));
  float ground=1.-smoothstep(.15,.55,abs(kind-1.));
  float visible=visibility(normal,incidence);
  // A crown scatters a little skylight through its outer needles.
  float diffuse=mix(.11+.89*incidence,.40+.54*incidence,tree);
  float cone=smoothstep(.02,.53,wi.z);
  float energy=cone*(.273+.727*max(0.,wi.z))*1.01/(.374+dot(L,L));
  float direct=min(1.,energy*diffuse*(1.+.47*ground+.42*tree));
  // A small secondary source on the shell. Its diffuse component falls
  // off with distance on both legs. Deep shadows receive little spill.
  vec3 fromPane=glassBounce.xyz-site;
  vec3 dir=normalize(fromPane);
  float facing=mix(.28+.72*max(0.,dot(normal,dir)),.64,tree);
  float scattered=glassBounce.w*facing*smoothstep(.05,.52,dir.z)
                 /(.59+dot(fromPane,fromPane));
  // A broad fill from the illuminated hemisphere, sampled in bank
  // coordinates. Retain the cool contact shadows and snow texture.
  float skyFacing=clamp(.53+.37*normal.z+.19*dot(normal,dir),.16,1.);
  float spread=1./(1.+.39*dot(fromPane,fromPane));
  float ambient=.265*arrival.y*spread*mix(skyFacing,.74,tree);
  direct*=arrival.x;
  float spill=scattered*(.06+.94*visible)+ambient*(.37+.63*visible);
  scattered+=ambient;
  result=vec4(min(1.,direct*visible+spill),min(1.,direct+scattered),kind*.1,1.);
 }`);
 const compose=vecProgram(`
 uniform mat2 map;
 uniform vec2 centre;
 out vec2 st;
 void main(){
   st=vec2(gl_VertexID&1,gl_VertexID>>1);
   vec2 uv=vec2(.11,.222)+st*vec2(.78,.52);
   gl_Position=vec4(centre+map*vec2(uv.x-.5,.4576-uv.y),0.,1.);
 }`,`
 uniform sampler2D plate, irradiance;
 uniform float strength;
 in vec2 st;
 out vec4 result;
 void main(){
   vec2 uv=vec2(.11,.222)+st*vec2(.78,.52);
   vec3 base=texture(plate,st).rgb;
   float lum=dot(base,vec3(.265,.655,.080));
   vec2 c=uv-vec2(.5,.4576);
   // Feather within the actual painted rim, away from black sky and stand.
   float mask=1.-smoothstep(.355,.381,length(c));
   mask*=smoothstep(.227,.249,uv.y)*(1.-smoothstep(.696,.738,uv.y));
   mask*=1.-smoothstep(.865,.992,lum);
   if(mask<.001)discard;
   const vec2 dx=vec2(1.38/768.,0.),dy=vec2(0.,1.38/512.);
   vec4 layer=texture(irradiance,st);
   vec4 blur=(texture(irradiance,st+dx)+texture(irradiance,st-dx)+texture(irradiance,st+dy)+texture(irradiance,st-dy))*.25;
   vec4 wide=(texture(irradiance,st+dx+dy)+texture(irradiance,st+dx-dy)+texture(irradiance,st-dx+dy)+texture(irradiance,st-dx-dy))*.25;
   vec4 surface=layer*.35+blur*.40+wide*.25;
   if(surface.a<.02)discard;
   float kind=surface.b*10./surface.a;
   float tree=1.-smoothstep(.24,.82,abs(kind-4.));
   float ground=1.-smoothstep(.25,.67,abs(kind-1.));
   mask*=smoothstep(.145,.294,lum);
   float rim=abs(c.x);
   // Reject sky around sparse tree branches and below the visible snow cap.
   // Frost brightens the blue sky towards the rim. Use the red channel
   // of the painted frame to gate the proxy, including the tree boundary.
   float glassEdge=smoothstep(.285,.384,length(c));
   float sky=.123+.333*glassEdge;
   mask*=mix(1.,smoothstep(sky,sky+.085,base.r),smoothstep(.192,.274,rim));
   mask*=mix(1.,smoothstep(.263,.41,lum),ground*smoothstep(.215,.32,rim));
   mask*=1.-smoothstep(.681,.735,uv.y+.93*c.x*c.x);
   float snow=smoothstep(.37,.69,lum);
   float reflected=surface.r;
   float influence=reflected*strength*mask;
   vec3 warm=vec3(1.,.51,.114);
   vec3 target=base+(1.-base)*warm*(.46+.47*snow+.07*tree);
   target.b*=1.-.18*snow;
   target.g*=1.-.038*snow;
   float weight=min(.756,1.-exp(-1.708*influence));
   weight*=1.-.085*smoothstep(.79,.95,lum);
   result=vec4(target*weight,weight);
 }`);
 const setup=(w,h,unit,lightPass)=>{
  gl.activeTexture(gl.TEXTURE0+unit);
  const target=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,target);
  const depth=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,depth);
  const params=linear=>{
   for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
   for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,linear?gl.LINEAR:gl.NEAREST);
  };
  params(lightPass);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,w,h);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
  let texture=depth;
  if(lightPass){
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
   gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)
  }else{
   texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);params(true);
   gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0)
  }
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Town shadow buffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
  return {target,texture}
 };
 const shade=setup(shadeSize,shadeSize,4,true),lightField=setup(mapW,mapH,5,false);
 gl.useProgram(receivers.p);gl.uniform1i(receivers.u('canopy'),4);
 gl.useProgram(compose.p);gl.uniform1i(compose.u('plate'),3);gl.uniform1i(compose.u('irradiance'),5);
 gl.useProgram(program);
 function buildScene(){
  const {vertices}=castleProxy();
  terrain=gl.createVertexArray();gl.bindVertexArray(terrain);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  gl.bindVertexArray(null);segments=vertices.length/4
 }
 const norm=v=>{const r=hypot(...v);return v.map(n=>n/r)};
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 return (pos,pose,dia,rx,ry,age)=>{
  if(!plateStamp||plateBlocked)return;
  const a=pose.a,b=pose.b;
  const dx=(pos[0]-rx)/dia,dy=(pos[1]-ry)/dia;
  const x=a*dx-b*dy,y=b*dx+a*dy,z=pos[2]/dia;
  const directRange=1-smooth((hypot(x,y,z)-.562)/.483);
  const distanceToGlass=max(0,hypot(x,y,z)*hypot(1,.39696*dia/F)/.39696-1);
  const fill=(1-smooth((distanceToGlass-.14)/3.96))/(1+.11*distanceToGlass**2);
  const envelope=max(fill,directRange);
  const gain=envelope*(1+.019*sin(age*7.19)+.011*sin(age*4.21));
  if(gain<.002||!townReady()||typeof bankHeight==='undefined')return;
  if(!terrain)buildScene();
  // Undo the orbit's off-axis projection. Reproject at Bank.raw's camera
  // pitch, preserving the emitter's apparent position and the actual depth.
  const sourceRadius=.39696/hypot(1,.39696*dia/F);
  const d=z/sourceRadius, lens=1/(1-pos[2]/F), width=(1-d/3.46)/.37646;
  const X=x*lens*width,V=(y*lens+.0424)*width;
  const Y=.965926*d-.258819*V,Z=.258819*d+.965926*V-.105;
  const [ca,sa]=bankAxes();
  const source=[ca*X-sa*Y,sa*X+ca*Y,Z];
  const gap=max(0,hypot(x,y,z)/sourceRadius-1);
  const reach=fill/(1+gap*gap*1.65);
  const shell=norm([source[0],source[1],source[2]+.105]);
  const forward=norm([-source[0],-source[1],-.115-Z]);
  const right=norm(cross(forward,[0,1,0])),up=cross(right,forward);
  const basis=[0,1,2].flatMap(i=>[right[i],up[i],forward[i]]);
  gl.bindVertexArray(terrain);
  for(const prog of [shadow,receivers]){
   const caster=prog===shadow;
   gl.useProgram(prog.p);
   gl.uniform3fv(prog.u('light'),source);gl.uniformMatrix3fv(prog.u('lampBasis'),false,basis);
   gl.bindFramebuffer(gl.FRAMEBUFFER,caster?shade.target:lightField.target);
   gl.viewport(0,0,caster?shadeSize:mapW,caster?shadeSize:mapH);
   if(!caster){
    gl.uniform2f(prog.u('axes'),ca,sa);
    gl.uniform2f(prog.u('arrival'),directRange/envelope,fill/envelope);
    gl.uniform4f(prog.u('glassBounce'),shell[0],shell[1],shell[2]-.105,.183*reach/envelope);
    gl.uniform3f(prog.u('eye'),-sa*3.3421,ca*3.3421,.7905)
   }
   gl.clear(caster?gl.DEPTH_BUFFER_BIT:gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);
   gl.drawArrays(gl.TRIANGLES,0,segments)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height);
  gl.useProgram(compose.p);gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);
  gl.uniformMatrix2fv(compose.u('map'),false,[2*dia*a/wd,-2*dia*b/ht,2*dia*b/wd,2*dia*a/ht]);
  gl.uniform2f(compose.u('centre'),2*(rx-.0006*dia*b)/wd,2*(ry-.0006*dia*a)/ht);
  gl.uniform1f(compose.u('strength'),gain);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.enable(gl.DEPTH_TEST);gl.useProgram(program)
 }
})();

// Project the centre and the swinging lamp axis with the same four-surface
// refraction as the model. The projected air is behind all opaque metal.
function lampImage(p,centre,R){
 const k=R/F, z=p[2]/R, f=1/(1-z*k);
 const x=(p[0]-centre[0])*f,y=(p[1]-centre[1])*f;
 const d=(x*x+y*y)/(R*R),b=d/(1+k*k*d);
 let u=0;
 if(z<k&&b<1){
  const m=.997;
  for(let j=0;j<4;j++){
   const q=b*(1-u)**2/(1-k*k*b*(2-u)*u);
   const dev=.012/m*(1/sqrt(max(.0001,m*m-q))-1/sqrt(2.25*m*m-q));
   const a=max(0,k*q-z)*dev*f/sqrt(1-k*k*q);
   u=(j?.5*u:0)+(j?.5:1)*a/(1+a)
  }
  u*=smooth((1-b)/.063)
 }
 return [centre[0]+x*(1-u),centre[1]+y*(1-u)]
}
const airGlow=(()=>{
 const p=gl.createProgram();
 function compile(type,src){
  const s=gl.createShader(type);
  gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(p,s);gl.deleteShader(s)
 }
 compile(gl.VERTEX_SHADER,`
 uniform vec3 screen;
 uniform vec4 source;
 uniform vec2 axis;
 out vec2 local,point;
 void main(){
  local=2.*vec2(gl_VertexID&1,gl_VertexID>>1)-1.;
  point=source.xy+mat2(axis,vec2(-axis.y,axis.x))*local*source.z;
  gl_Position=vec4(point*2./screen.xy,0.,1.);
 }`);
 compile(gl.FRAGMENT_SHADER,`
 uniform vec3 screen;
 uniform vec4 source,orb;
 uniform vec3 pose;
 uniform vec2 axis;
 uniform sampler2D plate;
 uniform highp sampler2D depth;
 uniform vec4 energy, emitter;
 in vec2 local,point;
 out vec4 glow;
 float openSky(vec2 st){
  if(st.y>=1.||pose.z<.5&&st.y>.456)return 0.;
  float flank=abs(st.x-.5);
  float luminance=dot(texture(plate,st).rgb,vec3(.25,.62,.13));
  if(flank<.215&&st.y>.456){
   float a=texture(plate,st-vec2(0.,.012)).g;
   float b=texture(plate,st+vec2(0.,.012)).g;
   float support=min(max(a,texture(plate,st-vec2(0.,.024)).g),max(b,texture(plate,st+vec2(0.,.024)).g));
   float wall=max(luminance,support*.83);
   if(flank<.15&&st.y<.696&&wall>.218)return 0.;
   if(st.y>=.636&&(wall>.222||max(a,texture(plate,st-vec2(0.,.058)).g)>.37||(st.y>.786&&flank<.154)))return 0.;
  }
  return 1.-smoothstep(.48,.91,luminance);
 }
 vec2 plateUV(vec2 xy){
  return (vec2(.5,.4576)+mat2(pose.x,-pose.y,pose.y,pose.x)*vec2(xy.x,-xy.y))*vec2(1.,2.);
 }
 float aperture(vec2 pos){
   vec2 uv=pos/screen.xy+.5;
   float a=2.*texture(depth,uv).r-1.;
   float z=-a*screen.z/(.36-a);
   float solid=a>.999?1.:1.-smoothstep(energy.z*10.,energy.z*25.,z-source.w);
   vec2 q=pos-orb.xy;
   return solid*mix(1.,openSky(plateUV(q)),energy.y*(1.-smoothstep(-2.,2.,length(q)-orb.z)));
 }
 void main(){
  vec2 hit=point-orb.xy;
  float edge=length(hit)-orb.z;
  if(emitter.w>0.){
   // Intersect the actual screen ray with both sides of the hollow globe.
   // Grazing rays see a wider patch, never a sprite pasted over the town.
   vec3 eye=vec3(0.,0.,screen.z/orb.w);
   vec3 dir=normalize(vec3(hit,-screen.z));
   float nearRay=-dot(dir,eye);
   float discr=1.-dot(eye,eye)+nearRay*nearRay;
   if(discr<=0.)discard;
   vec2 st=plateUV(hit);
   if(st.y>.925)discard;
   vec3 plateCol=texture(plate,st).rgb;
   float mask=openSky(st)*(1.-smoothstep(.76,.91,st.y));
   float mu=sqrt(discr);
   vec3 front=eye+dir*(nearRay-mu),back=eye+dir*(nearRay+mu);
   vec3 normal=normalize(emitter.xyz);
   float f=max(0.,2.-2.*dot(front,normal)),b=max(0.,2.-2.*dot(back,normal));
   float width=.022+.068*min(1.,length(emitter.xyz)-1.);
   float scatter=exp(-f/width)+.77*exp(-b/width);
   float tail=exp(-f/(width*4.))+.72*exp(-b/(width*4.));
   float intensity=(1.-smoothstep(.76,1.,dot(local,local)))*emitter.w*(.68*scatter+.28*tail)*mask*smoothstep(.0,.152,mu);
   vec3 color=plateCol+(1.-plateCol)*vec3(1.,.52,.127);
   glow=vec4(color*intensity,intensity);return;
  }
  float behind=energy.y*(1.-smoothstep(-.044,.044,edge/orb.z));
  float transmit=mix(1.,openSky(plateUV(hit)),behind);
  if(transmit<.001)discard;
  // Sample the projected opening, not one binary visibility ray.
  vec2 a=axis*energy.z*energy.w;
  vec2 b=vec2(-a.y,a.x);
  float facing=(2.*aperture(source.xy)+aperture(source.xy+a)+aperture(source.xy-a)
   +aperture(source.xy+b)+aperture(source.xy-b))/6.;
  float rim=exp(-pow(abs(edge)/(.057*orb.z),2.))*energy.y;
  vec2 q=local*vec2(1.24,1.);
  float r2=dot(q,q);
  float inner=exp(-r2*32.);
  float outer=exp(-r2*6.4/(1.+.45*behind+.32*rim));
  float strength=energy.x*facing*transmit*(1.-.19*behind-.14*rim);
  float a0=(.58*inner+.43*outer)*(1.-smoothstep(.74,1.,r2))*strength;
  vec3 honey=mix(vec3(1.,.51,.125),vec3(1.,.815,.418),inner);
  glow=vec4(honey*a0,a0);
 }`);
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const u=Object.fromEntries(['screen','source','axis','orb','pose','energy','emitter','plate','depth'].map(k=>[k,gl.getUniformLocation(p,k)]));
 gl.useProgram(p);gl.uniform1i(u.plate,2);gl.uniform1i(u.depth,1);gl.useProgram(program);
 return ([lights,centre,R,edge,pose,dia,t])=>{
  gl.useProgram(p);gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform3f(u.screen,wd,ht,F);
  gl.uniform4f(u.orb,...centre,edge,R);
  gl.uniform3f(u.pose,pose.a/dia,pose.b/dia,plateStamp&&!plateBlocked?1:0);
  for(const [i,light] of lights.entries()){
   const aft=i===2,up=paneUp[i],s=hypot(...up),dz=F-light[2];
   const [x,y]=lampImage(light,centre,R);
   const [ex,ey]=lampImage(light.map((v,k)=>v+up[k]),centre,R);
   const a=Math.atan2(ey-y,ex-x);
   const look=[centre[0]-light[0],centre[1]-light[1],dz];
   const cap=1-.64*smooth((abs(look[0]*up[0]+look[1]*up[1]+look[2]*up[2])/(s*hypot(...look))-.46)/.49);
   const behind=smooth(.5+(R*R/F-light[2])/(.21*R));
   const breath=1+.032*sin(6.7*t+i*1.7)+.018*sin(10.43*t+.8*i);
   const width=(aft?62:46)*s*F/dz;
   const vector=[light[0]-centre[0],light[1]-centre[1],light[2]].map(v=>v/R);
   const length=hypot(...vector),gap=max(0,length-1);
   const reach=1-smooth((gap-.12)/3.18);
   if(reach>0){
    const perspective=R/(length-R*vector[2]/F);
    const strength=(aft?.244:.092)*breath*reach/(1+gap*gap*1.48);
    gl.uniform4f(u.emitter,...vector,strength);
    gl.uniform4f(u.source,vector[0]*perspective+centre[0],vector[1]*perspective+centre[1],edge*(.68+.46*min(1,gap)),light[2]);
    gl.uniform2f(u.axis,1,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
   }
   gl.uniform4f(u.emitter,0,0,0,0);
   gl.uniform4f(u.source,x,y,width,light[2]);
   gl.uniform2f(u.axis,cos(a),sin(a));
   gl.uniform4f(u.energy,(aft?.72:.52)*cap*breath,behind,s,aft?5.2:3.3);
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
  }
  gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.useProgram(program)
 }
})();

function renderLit(x,y,sc,mirror=false,lamps=null){
 gl.uniform3f(uOrigin,x,y,sc);
 gl.uniform1f(uSpan,410);
 gl.uniform2f(uViewport,cv.width,cv.height);
 gl.activeTexture(gl.TEXTURE1);
 if(rw!==cv.width||rh!==cv.height){
  rw=cv.width;rh=cv.height;
  gl.bindTexture(gl.TEXTURE_2D,occ);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,rw,rh,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
 }
 gl.bindTexture(gl.TEXTURE_2D,null);
 gl.activeTexture(gl.TEXTURE0);
 gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,resolution,resolution);
 gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniform1i(uDepth,1);
 for(const b of batches)if(b.k)b.draw(true);
 gl.bindFramebuffer(gl.FRAMEBUFFER,ofb);gl.viewport(0,0,rw,rh);gl.clear(gl.DEPTH_BUFFER_BIT);
 gl.uniform1i(uDepth,0);gl.colorMask(false,false,false,false);
 for(const b of batches)if(b.k&&b!==strands)b.draw(2);
 gl.colorMask(true,true,true,true);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.bindTexture(gl.TEXTURE_2D,map);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,occ);
 if(lamps)airGlow(lamps);
 if(mirror){
  gl.uniform1i(mirrorFlag,1);
  // Only solid silhouettes and articulated limbs. Skip fibers and tiny fittings.
  for(const b of batches)if(b.k&&b!==strands&&b!==tube&&b!==bead)b.draw(2);
  gl.uniform1i(mirrorFlag,0)
 }
 for(const b of batches)if(b.k&&b!==strands)b.draw(false);
 if(strands.k){
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  strands.draw(false);gl.disable(gl.BLEND)
 }
}

function mesh(cols,rows,sample){
 const verts=[],indices=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const k=j*(cols+1)+i;verts.push(...sample(i/cols,j/rows));
  if(i*j)indices.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1)
 }
 return batch(verts,indices)
}
function batch(vertices,indices){
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 function buffer(type,data,mode){const b=gl.createBuffer();gl.bindBuffer(type,b);gl.bufferData(type,data,mode);return b}
 function attr(i,n,stride,off,inst){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,off*4);gl.vertexAttribDivisor(i,inst)}
 buffer(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
 attr(0,3,6,0,0);attr(1,3,6,3,0);
 buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
 const data=new Float32Array((indices.length===60||indices.length===576||indices.length===2304||indices.length===36?12288:indices.length===48?28000:256)*18),buf=buffer(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
 for(let i=0;i<5;i++)attr(i+2,i===4?2:4,18,4*i,1);
 const obj={data,k:0,draw(upload){
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  if(upload===true)gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,this.k);
  gl.drawElementsInstanced(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0,this.k/18);if(upload===false)this.k=0
 }};batches.push(obj);return obj
}
function round(u,v){const r=sin(v*PI),p=[r*cos(u*tau),-cos(v*PI),r*sin(u*tau)];return [...p,...p]}
const sphere=mesh(24,16,round),bead=mesh(12,8,round),tube=mesh(10,1,(u,v)=>[cos(tau*u),2*v-1,sin(tau*u),cos(tau*u),0,sin(tau*u)]);
const cube=(()=>{
 let vs=[],ids=[];
 for(let i=0;i<3;i++)for(let j of [-1,1]){
  const n=[0,0,0];n[i]=j;
  const k=vs.length/6;
  for(let a of [-1,1])for(let b of [-1,1]){const p=n.slice();p[(i+1)%3]=a;p[(i+2)%3]=b;vs.push(...p,...n)}
  ids.push(k,k+1,k+3,k,k+3,k+2)
 }
 return batch(vs,ids)
})();
const I=[1,0,0,0,0,1,0,0,0,0,1,0],stack=[];
let M=I;
function mult(A,B){
 const m=[];
 for(let k=0;k<12;k+=4)for(let j=0;j<4;j++)m.push(A[k]*B[j]+A[k+1]*B[4+j]+A[k+2]*B[8+j]+(j===3?A[k+3]:0));
 return m
}
function pose(x,y,z,roll=0,yaw=0,pitch=0,s=1){
 const a=cos(roll)*s,b=sin(roll)*s,h=cos(yaw),j=sin(yaw),u=cos(pitch),v=sin(pitch);
 return [a*h,a*j*v-b*u,a*j*u+b*v,x,b*h,b*j*v+a*u,b*j*u-a*v,y,-s*j,s*h*v,s*h*u,z]
}
function push(...args){stack.push(M);M=mult(M,pose(...args))}
function pop(){M=stack.pop()}
function at(x,y,z){return [M[0]*x+M[1]*y+M[2]*z+M[3],M[4]*x+M[5]*y+M[6]*z+M[7],M[8]*x+M[9]*y+M[10]*z+M[11]]}
const shades=new Map();
function emit(type,m,color,r0=1,r1=1){
 const a=type.data;let k=type.k; if(k+18>a.length)throw Error("Instance capacity "+a.length);
 a.set(m,k);k+=12;
 let rgba=shades.get(color);
 if(!rgba){let n=parseInt(color.slice(0,6),16);rgba=[(n>>16)/255,(n>>8&255)/255,(n&255)/255,color[6]==='m'?1:color[6]==='l'?2:color[6]==='f'?3:color[6]==='c'?4:color[6]==='w'?5:color[6]==='k'?6:color[6]==='g'?7:color[6]==='s'?8:color[6]==='e'?9:color[6]==='p'?10:color[6]==='a'?11:color[6]==='r'?12:0];shades.set(color,rgba)}
 a.set(rgba,k);a[k+4]=r0;a[k+5]=r1;type.k=k+6
}
function solid(type,color,x,y,z,w,h,d,r=0,a=0,b=0){
 const m=mult(M,pose(x,y,z,r,a,b));
 for(let k=0;k<12;k+=4){m[k]*=w;m[k+1]*=h;m[k+2]*=d}emit(type,m,color)
}
function ball(color,x,y,z,w,h=w,d=w,r=0,a=0,b=0){solid(max(w,h,d)<5?bead:sphere,color,x,y,z,w,h,d,r,a,b)}
function box(...args){solid(cube,...args)}
function rod(color,A,B,r,s=r){
 const [x,y,z]=A, dx=B[0]-x,dy=B[1]-y,dz=B[2]-z, len=hypot(dx,dy,dz);
 if(len<.001)return;
 const q=hypot(dx,dy),u=q?dy/q:1,v=q?-dx/q:0;
 emit(tube,mult(M,[u,dx/2,v*dz/len,x+dx/2,v,dy/2,-u*dz/len,y+dy/2,0,dz/2,q/len,z+dz/2]),color,r,s)
}
function chain(color,r,...points){
 for(let i=0;i<points.length;i++){
  const p=points[i],w=p[3]??r;
  if(i)rod(color,points[i-1],p,points[i-1][3]??r,w);
  ball(color,p[0],p[1],p[2],w)
 }
}
function curve(color,width,A,B,C,D,n=12){
 let prev=A;
 for(let i=1;i<=n;i++){
  const u=i/n,v=1-u,p=A.map((a,j)=>v*v*v*a+3*v*v*u*B[j]+3*v*u*u*C[j]+u*u*u*D[j]);
  rod(color,prev,p,width);if(i<n)ball(color,...p,width);prev=p
 }
}
// Smooth, oriented sections. Each row specifies length, vertical offset,
// lateral offset, vertical radius and width. Stations also control taper.
function loft(rows,vertical=false,pleats=0,rough=0,cols=32){
 const p=(u,v)=>{
  const t=sat(v)*(rows.length-1),i=Math.floor(t),s=t-i;
  const [offset,center,z,r,w]=rows[0].map((_,d)=>{
   const [a,b,c,e]=[-1,0,1,2].map(j=>rows[max(0,min(i+j,rows.length-1))][d]);
   return b+.5*s*(c-a+s*(2*a-5*b+4*c-e+s*(3*b-a-3*c+e)))
  });
  const a=u*tau;
  const f=1+rough*(sin(pleats*a+.95*sin(5*v+a*2))+.4*cos(2*pleats*a-v*8))*(.36+.64*sin(v*PI));
  const A=center+max(.015,r)*cos(a)*f,B=z+max(.015,w)*sin(a)*f;
  return vertical?[A,offset,B]:[offset,A,B]
 };
 return mesh(cols,(rows.length-1)*4,(u,v)=>{
  const du=p(u+.001,v).map((x,i)=>x-p(u-.001,v)[i]),dv=p(u,v+.0003).map((x,i)=>x-p(u,v-.0003)[i]);
  const N=du.map((_,i)=>du[(i+1)%3]*dv[(i+2)%3]-du[(i+2)%3]*dv[(i+1)%3]);
  const len=hypot(...N)*(vertical?-1:1);
  return [...p(u,v),...N.map(x=>x/(len||1))]
 })
}
function form(m,color){emit(m,M,color)}
function twig(col,r,endRadius,A,B,C,D,steps=6){
 let prev=A;
 for(let j=1;j<=steps;j++){
  const t=j/steps,v=1-t,point=A.map((x,i)=>v*v*v*x+3*v*v*t*B[i]+3*v*t*t*C[i]+t*t*t*D[i]);
  rod(col,prev,point,(r*v+endRadius*t)+(r-endRadius)/steps,r*v+endRadius*t);
  prev=point
 }
}
function seed(i){const v=sin(i*238.113+63.33)*2737.231;return v-Math.floor(v)}


// Each strand uses the twelve matrix slots for four control points.
// The GPU evaluates a tapering ribbon along its three-dimensional spline.
const strands=mesh(1,8,(u,v)=>[u*2-1,v,0,0,0,1]);
function filament(A,B,C,D,r,color){
 const [a,b,c]=at(...A),[d,e,f]=at(...B),[g,h,i]=at(...C),[j,k,l]=at(...D);
 emit(strands,[a,b,c,d,e,f,g,h,i,j,k,l],color,-r,1)
}

const gold='c18b49m',bright='ebc985m',ivory='dfdfdaf',red='8a1727c',wine='651729c',boot='291b25',leather='49242a',light='ffe0a2l',sides=[-1,1];
function parcel(x,y,z,w,h,d,color,angle){
 push(x,y,z,angle,.14);
 box(color,0,0,0,w,h,d);box(color,0,h-2,0,w+1,2.4,d+1);
 box(gold,0,0,0,2.1,h+.7,d+1.4);box(gold,0,0,0,w+1.35,h+.85,2);
 for(const k of sides)curve(bright,.98,[0,h,0],[k*13,h+3,-2],[k*8,h+13,3],[0,h,0],8);
 pop()
}
// The reins are timed from a single gesture, with each successive pair
// receiving the tension after the wave has crossed the preceding segment.
let cueStart=-10,strokeAge=10,glance=0,lookDown=0,joy=0,nextCue=0,played=false,paceClock=0,lastSec=0;
function resetDriver(){
 cueStart=-10;strokeAge=10;nextCue=0;played=false;paceClock=lastSec=0;
 glance=lookDown=0
}
function drive(t,mark){
 if(mark>nextCue&&t-cueStart>3.18){
  nextCue=mark;
  if(!paused){cueStart=t;played=false}
 }
 strokeAge=t-cueStart;
 joy=.51+.116*sin(t*1.41)+.31*smooth(strokeAge/.42)*gaussian(strokeAge-.8,.57)+.1*sin(t*2.7+.3);
}
function reinSound(x,power,listen=false){
 if(!played&&strokeAge>=.376&&!paused){
  played=true;
  if(strokeAge<.69)audio?.swish(x,power,listen)
 }
}
function guideTime(t){
 const dt=t-lastSec;lastSec=t;
 const pulse=sin(PI*sat((strokeAge-1.23)/1.93))**2;
 paceClock+=dt*(1+.02*pulse);
 return paceClock
}
function armMotion(side){
 const u=strokeAge-(side>0?.057:0);
 const lift=smooth(u/.36)*(1-smooth((u-.36)/.3));
 const release=smooth((u-.42)/.26)*(1-smooth((u-.68)/.54));
 const wrist=.27*gaussian(u-.4,.14)-.32*gaussian(u-.69,.16);
 return [lift,release,wrist]
}
// Torso, turned head, gathered sleeves and trailing hat, lofted across measured sections.
const parka=loft([[-11,1,0,9,10],[-5,2,0,32,28],[3,3,0,34,29],[12,4,0,32,28],[15,5,0,30,27],[21,4,0,31,27],[31,3,0,30,25],[44,1,0,25,24],[53,-2,0,21,24],[59,-1,0,13,16],[62,0,0,4,6]],true,15,.026,64);
// Cranial profile with relief around the orbits, malar pads, nasal bridge and alae.
function through(stations,v){
 const t=sat(v)*(stations.length-1),i=Math.floor(t),s=t-i;
 return stations[0].map((_,d)=>{
  const [a,b,c,e]=[-1,0,1,2].map(j=>stations[max(0,min(i+j,stations.length-1))][d]);
  return b+.5*s*(c-a+s*(2*a-5*b+4*c-e+s*(3*b-a-3*c+e)))
 })
}
const cranium=[[-15,5,1,2],[-12,5,10,10],[-8,4,13.4,13],[-4,3,14.4,14],[1,1.3,15.8,15.3],[5,0,16,15.7],[9,0,16.3,15.3],[14,-1,16.7,15.7],[21,-2,14,13.8],[26,-4,8,7],[28,-4,.5,.5]];
const skull=coachSurface(114,82,(u,v)=>{
 const [y,center,r,w]=through(cranium,v),z=w*sin(u*tau),a=abs(z),front=cos(u*tau);
 const pad=(h,d,x,b)=>gaussian(y-h,d)*gaussian(a-x,b);
 const arch=1.14*pad(10.24,2.1,7,5.2)-.61*pad(7.23,1.89,7.53,3.8);
 const cheek=3.1*pad(1.71,4.9,8.35,4.73)+.64*pad(5.2,1.16,7.5,3.1);
 const crease=-.54*pad(-2,3,5.7-y*.37,.71)+.11*sin(5*y-.24*a)*pad(12,1.9,3,6);
 const bridge=3.63*pad(6.1,5.3,0,2.19)+5.04*pad(2.06,2.51,0,3.13)+2.5*pad(1.05,1.48,3.22,1.42);
 const mouth=1.66*pad(-4.84,3.8,0,6.42)-.54*pad(-5.4,1,4.89,1.6);
 return [center+r*front+smooth(front*2)*(arch+cheek+crease+bridge+mouth),y,z]
});
// Continuous shoulder-to-wrist cloth, compressed on the inside of the elbow.
const armLine=[[-9,48,1],[-7,47,8.45],[-4,43,11.38],[.1,35.9,11.86],[3.4,28.8,11.09],[7.38,23.1,10.81],[13.2,20.7,10.32],[19,20.4,10.53],[25,20.3,9.96],[33,20,9.92],[40,20,8.8]];
const sleeve=coachSurface(52,68,(u,v)=>{
 const [x,y,r]=through(armLine,v),a=tau*u;
 const bend=-1.108+1.108*smooth((v-.35)*3.2);
 const folds=sin(57*v+1.7*cos(2*a+5*v)+1.4*sin(a))+.42*sin(109*v-1.6*sin(a*3));
 const radius=r+(.31+.91*gaussian(v-.54,.2))*(folds*.64+.3*cos(a*8+8*v))*sin(PI*v);
 const offset=radius*cos(a);
 return [x-sin(bend)*offset,y+cos(bend)*offset,radius*sin(a)]
},-1);
const knee=loft([[-11,8,0,2,2],[9,8,0,12,12],[26,9,0,11.8,11.6],[36,9,0,10.6,10.3],[43,7,0,8.4,8.5],[46,5,0,3.9,5],[47,4,0,.2,.3]],false,8,.021,38);
const velvetHat=loft([[-43,11,0,.1,.1],[-39,20,0,4,4],[-33,28,0,6,7],[-26,32,0,8.5,10],[-17,32,0,11.7,14],[-10,29,0,12.6,17],[-2,27,0,12,18],[7,24,0,9,15],[14,19,0,5,10],[17,17,0,1,1]],false,9,.044,44);
const brim=loft([[12,-1,0,16,16],[14,-1,0,19,18.5],[18,-1,0,20,19],[22,-2,0,19,18.5],[24,-3,0,15,14]],true,23,.019,64);
const mane=loft([[-43,30,0,.4,.3],[-38,27,0,5,6],[-29,19,0,12,14],[-22,14,0,15,17],[-13,7,0,18,19],[-8,4,0,13,16],[-6,4,0,8,14]],true,15,.058,52);
const whites=['c4c0b9f','e3e1daf','fff9ebf','d4d7d9f','abafb3f','e6e9edf'];
const silver=['c5c6bef','d1d1cbf','b3b0a8f','e3ded3f','acb0b4f','f5f2eaf','e6e6e2f','cccac0f'];
const fleece=['fff4def','e8e2d7f','dad9d4f','ebeeedf','d7d1c7f','fff6eaf','e6e5e3f'];
function furRing(x,y,z,rx,rz,length,n=60){
 const count=n*2;
 for(let i=0;i<count;i++){
  const a=2.39996323*i,co=cos(a),si=sin(a),h=length*(.18+.75*seed(i+4)),r=seed(i+12)*1.6;
  const u=x+(rx-.8)*co,w=z+(rz-.8)*si,v=y+.87*sin(7*a)+(seed(i+65)-.3)*length*.77;
  const s=1.6*seed(i*13.4)-.8,m=sin(11*a)*.75;
  const A=[u,v,w],B=[u+co*(r+2.6),v+.45*h,w+si*(r+2.6)];
  const C=[u+co*(r+3)+s,v-h*.62,w+si*(r+3)+m];
  const D=[u+co*(r+1.3)+s*2+m,v-h,w+si*(r+1.6)+m+2*s];
  const col=fleece[(i*13)%7];
  filament(A,B,C,D,.7+seed(i)*.56,col);
 }
}
// The undercoat carries the volume and shadow. Fine guard hairs follow the same waves.
const waves=[];
function softLocks(){
 const {patch,finish}=deerSurfaces();
 function lock(path,index){
  const phase=2.41*index,base=.75+.108*seed(index+21);
  const surface=(u,v)=>{
   const [x,y,z,r]=through(path,v),a=tau*u+.77*sin(phase+v*5.2);
   const w=max(.035,r)*(1+.084*cos(5*a+v*7)+.043*sin(8*a-v*8));
   return [x+w*cos(a),y+.38*w*sin(a+phase),z+w*sin(a)]
  };
  patch(18,23,surface,(u,v)=>{
   const tone=base+.052*sin(6.283*u*6+phase-v*5)-.095*cos(PI*v);
   return [tone,tone+.003,tone-.008,3]
  });
  const curls=[];
  for(let i=0;i<19;i++){
   const k=i*23+index*521.87,a=2.39996*i,b=seed(k+13)*.32-.16;
   const start=seed(k+2)*.68,end=min(1,start+.26+.47*seed(k+9));
   const rnd=seed(k+12),h=.96+2.32*rnd;
   const points=[0,.29,.69,1].map((s,j)=>{
    const v=start+(end-start)*s,u=a+b*s*.52;
    const [x,y,z]=surface(u,v);
    const offset=j===0?-.44:j===3?.51:h;
    return [x+offset*cos(tau*u),y-(j===3?rnd*3.49:0),z+offset*sin(tau*u)]
   });
   curls.push([...points,.20+.21*seed(k+70),silver[i%8]])
  }
  waves.push(curls)
 }
 for(let layer=0;layer<2;layer++)for(let i=-6;i<=6;i++){
  const q=i+6+13*layer,b=i/6,r=b*b,u=seed(q+90),a=1.56*sin(q*2.2);
  const x=17.1-14.8*r,z=15.4*b,L=46-16*r-10*layer+4.4*sin(3.85*q);
  const y=-9.52+9*r,reach=12-5*r+2*layer;
  const j=3.13+1.26*u;
  lock([[x-1,y+1,z,.7],[x+2.7,y-.8,z*1.12,j*.91],
    [x+reach*.56,y*.77-L*.23,z*1.17+a,j*1.15],
    [x+reach*.77+.83*a,y*.54-L*.46,z*1.1+a*.36,j*1.21],
    [x+reach*.94,y*.29-L*.71,z*1.13-a,j*1.05],
    [x+reach+.72,-L+3,z*1.04-.62*a,j*.73],
    [x+reach-1,-L,z+a*.54,j*.43],[x+reach-3.1,-L+.61,z+a,.08]],q)
 }
 return finish()
}
const undercoat=softLocks();
function beard(t){
 const lod=.24;
 for(const side of sides){
  for(let i=0;i<485*lod;i++){
   const k=i*1.723,angle=1.09+2.06*seed(k+1),x=cos(angle)*17,z=side*sin(angle)*17.2;
   const a=4*sin(angle*14)+2*seed(k),b=side*seed(k+8)*5;
   const d=7+14*seed(k+11)+1.2*sin(t*3+angle*5);
   filament([x,18,z],[x+6+a*1.33,3,z+b*1.22],[x-9-a*1.55,-4-d,z+b+5*side],[x+2-3*sin(k),-d,z-b*.18],(1.55)*(.46+seed(k+4)),silver[i%8])
  }
 }
 push(0,0,0,.027*sin(t*3.1),.023*sin(t*2.6));
 for(let i=0;i<(85);i++){
  const z=35*(seed(i+4)-.5),a=z*z/301,x=18-14*a,r=seed(i+88);
  const y=-9+10*a,L=21-7*a+17*r,w=sin(2.4*i)*4;
  filament([x-1,y,z],[x+5+5*r,y-2,z*1.17+w],[x+18-7*a,-L*.78,z*1.22-w],[x+10-6*a,-L,z*1.04+w],.24+r*.24,silver[i%8])
 }
 form(mane,'c2c1baf');undercoat();
 for(const group of waves)for(let i=0;i<(19);i++)filament(...group[i]);
 pop();
 for(const k of sides){
  for(let i=0;i<(94);i++){
   const h=seed(2*i+6),s=seed(9*i+3),drop=1+3.68*h;
   filament([18.16+1.2*h,.1-drop*.63,k*(h*3-1.58)],[23.6+1.8*s,1.04-drop*1.1,k*(4+2*s)],[20+2*h,-11-drop,k*(13+h*6)],[12+5*s,-1-drop*.93+sin(i)*2.3+2*joy,k*(16+3*h)],1.02,silver[3+i%5])
  }
 }
}
function eye(k,t){
 const blink=.06+.94*smooth(min(1,abs((t+1.6)%4.4-2.2)*12));
 const lid=blink*(.913-.24*joy),shift=.47*glance-.08*k+.08*sin(t*1.63);
 const gaze=lookDown*.33+.048+.08*cos(t*1.62);
 push(13.57,7.36+.19*joy,7.25*k,0,-.485*k);
 ball('854a37p',0,.12,0,1.8,1.73*lid,3.4);
 ball('e9dcc7p',.89,.1,0,1.15,1.52*lid,2.82);
 push(0,gaze*lid,shift);
 ball('384c4ee',1.67,.04,0,.79,1.43*lid,1.49);
 ball('110f0de',2.2,.06,0,.42,1.04*lid,.94);
 ball('fffbeel',2.63,.65*lid,-.43,.245*blink);pop();
 curve('b6775dp',.54,[.35,-.1,-3],[1.68,2.36*lid,-2],[1.77,2.36*lid,2],[.24,0,3],8);
 curve('c48770p',.45,[.42,-.45,-3],[1.69,-1.64*lid,-2],[1.48,-1.51*lid,2],[.24,-.29,3],9);
 for(let j=0;j<3;j++){
  const y=-1.85-j*.51;
  filament([.75,y,-2.14*k],[1.72,y-.43,0],[1.31,y-.47,2*k],[-.84,y+.73,5*k],.21,'a16554p');
  filament([.89,.1-j*.28,2.62*k],[1,.85-j*.5,4*k],[0,1.15-j,5.1*k],[-1.35,1.37-j*1.4,6.65*k],.135,'884d40p')
 }
 push(0,-.89+.31*joy+.26*sin(t*1.43+k*.4),0,.014*sin(t*2.7));
 for(let i=0;i<(20);i++){
  const h=seed(i+1),s=seed(i+2.5);
  filament([-.76+s*1.3,2.14+h*2.33,-(3.37+1.18*s)*k],[3.57,3.98+h*2.5,-1*k],[2.3+s,4.1+h*1.73,4*k],[-.83+s*1.52,1.4+h*1.13,(6.4+s)*k],.5,whites[i%6])
 }
 pop();pop()
}
// A curved lip line with a soft lower edge and a narrow glimpse of teeth.
function lipBand(height,offset,depth){
 return coachSurface(18,42,(u,v)=>{
  const z=2*v-1,span=max(.002,1-z*z),ang=tau*u;
  return [19.25+depth-2.14*z*z+cos(ang)*.51*span,2.18*z*z+span*(height*sin(ang)+offset),6.58*z]
 })
}
const lipLine=lipBand(.85,0,0),lowerLip=lipBand(.52,-1,-.17),teeth=lipBand(.33,.31,.095);
function face(t){
 emit(skull,M,'dd9c7aa',1,joy);
 // The smile opens at the centre, with lifted corners following the cheeks.
 push(0,-5.52-.31*joy,0);
 const rise=.72+joy*.63;
 solid(lipLine,'592a23p',0,0,0,1,rise,1);
 solid(lowerLip,'b56651p',0,0,0,1,rise,1);
 solid(teeth,'e9d4b8p',0,0,0,1,rise,1);
 pop();
 for(const k of sides){
  ball('ca8466p',-3,1,15*k,3.6,5.6,2.6,-.19);
  ball('ab664dp',-2,1,17*k,1.9,3.35,.88);
  ball('813f30p',19.5,.42,2.8*k,.93,.35,.72,.23);
  eye(k,t);
  const point=a=>[20.36-1.92*cos(a),2.72+3.63*sin(a),k*(8.1+5.25*cos(a))];
  for(let i=0;i<32;i++)rod('cb9f5cm',point(i*tau/32),point((i+1)*tau/32),.21);
  curve('c59750m',.24,point(0),[8,5,k*15],[3,6,17*k],[-3,4,k*17],9);
  ball(bright,18.44,2.72,k*13.4,.55)
 }
 curve(bright,.25,[22.28,2.72,-2.85],[23.2,7,-2.4],[23.2,7,2.4],[22.28,2.72,2.85],10);
 beard(t);
 form(velvetHat,'8e1220c');form(brim,'e1e2dbf');
 furRing(-1,18,0,19.1,18.7,5.6,98);furRing(-2,22,0,18,17.8,3.2,74);
 const y=12+sin(4*t)*1.6;
 ball('e5e2dcf',-43,y,0,7.2,8.4,7.5);furRing(-43,y+1,0,6.6,6.8,6.4,35);
}
// Build the two fairleads while the coach's model frame is active.
// Retain the local forward vector so the strap crosses the rail tangentially.
function reinGuide(side){
 const k=side?1:-1,z=k*18;
 const centre=at(83,34.4,z);
 centre.axis=at(84,34.4,z).map((x,i)=>x-centre[i]);
 ball('986331m',83,28.28,z,2.1,1.4,2.84);
 rod('835728m',[83,28.46,z],[83,31.04,z],1.22,.84);
 const point=a=>[83,34.4+3.46*cos(a),z+2.42*sin(a)];
 const count=14;
 for(let i=0;i<count;i++){
  const a=point(tau*i/count),b=point(tau*(i+1)/count);
  rod('c79347m',a,b,.58);

 }
 return centre
}
// Inputs are the live glove / bit sockets, already in world space. The
// travelling pulse uses the same clock through all three spans of a rein.
function drawRein(A,B,scale,side,segment,seconds,guide=null){
 const guided=segment===0&&guide;
 const orbiting=true, sign=side?1:-1;
 const t=seconds-.057*side, big=false;
 const dx=B[0]-A[0],dy=B[1]-A[1],dz=B[2]-A[2],len=hypot(dx,dy,dz);
 if(!(len>.01&&scale>0))return;
 const length=len/scale,steps=24;
 const horiz=hypot(dx,dz),nx=horiz>1e-4?-dz/horiz:0,nz=horiz>1e-4?dx/horiz:1;
 // Longitudinal slack is gently lifted on the backswing. The quick
 // downstroke releases a crest, a trough and a smaller settling ripple.
 const amp=segment===0?1:segment===1?.71:.5;
 const restSag=min(9.6,length*.069);
 const stride=age*7.72+side*.84-segment*.68;
 const knots=[];
 const dist=(P,Q)=>hypot(P[0]-Q[0],P[1]-Q[1],P[2]-Q[2]);
 const nearLen=guided?dist(A,guide):0,farLen=guided?dist(guide,B):len;
 const pin=guided?max(4,min(steps-7,Math.round(steps*.255))):0;
 const axial=guided?(guide.axis||[dx*scale/len,dy*scale/len,dz*scale/len]):null;
 let cx=0,cy=0,glass=0,bend=0;
 if(orbiting){
  const r=orb.getBoundingClientRect(),edge=r.width*.3975;
  cx=r.left+r.width*.5-wd*.5;cy=ht*.5-r.top-r.width*.457;
  glass=edge/sqrt(1+(edge/F)**2);
  // Approximate the arc/chord difference under a lightly tensioned strap.
  bend=min(19*scale,len*len/(8*glass))
 }
 for(let i=0;i<=steps;i++){
  const u=i/steps,v=1-u,arch=4*u*v;
  if(i===0||i===steps){knots.push(i===0?A:B);continue}
  if(guided&&i===pin){knots.push(guide);continue}
  const q=t-.24*(segment+u),gate=smooth(u/.195)*smooth(v/.18);
  let move=0,twist=0;
  if(q>0&&q<1.22){
   const wind=smooth(q/.36)*(1-smooth((q-.36)/.30));
   const snap=gaussian(q-.51,.072),drop=gaussian(q-.668,.091);
   const tail=(2.65*gaussian(q-.82,.10)-.94*gaussian(q-.982,.122))*(1-smooth((q-1)/.22));
   move=amp*gate*(6.85*wind+18.6*snap-7.9*drop+tail);
   twist=amp*gate*(2.85*snap-1.6*drop)
  }
  const sag=restSag*arch*(1+.072*sin(stride-u*1.72));
  const vertical=orbiting?max(-13,move-sag):move-sag;
  // Pass outside the neck on the way to each bit, leaving the endpoint
  // exactly on the bit even when the head pitches on the stride.
  const away=sign*scale*(twist+arch*((3.3)+u*(8.2)+.55*sin(stride*.63-2*u)));
  let x=A[0]+u*dx+away*nx,y=A[1]+u*dy+vertical*scale,z=A[2]+u*dz+away*nz;
  if(guided){
   // Both spans approach the same bore along the coach's forward axis.
   // The bore constrains position only, so a travelling impulse is not
   // restarted at the rail. The leather remains free on either side.
   const before=i<pin,p=before?1-i/pin:(i-pin)/(steps-pin);
   const target=before?A:B,localLength=before?nearLen:farLen;
   const tangent=min(localLength/scale*.86,before?38:132)*(before?-1:1);
   const blend=p*p*(2-p),handle=tangent*p*(1-p)*(1-p);
   const spanPoint=j=>guide[j]+(target[j]-guide[j])*blend+axial[j]*handle;
   const freedom=smooth(p/(before?.56:.19));
   const sideways=away*freedom*(before?.11:smooth(p/.33));
   x=spanPoint(0)+sideways*nx;
   y=spanPoint(1)+scale*freedom*(before?.18:1)*vertical;
   z=spanPoint(2)+sideways*nz
  }
  if(orbiting){
   const rr=hypot(x-cx,y-cy,z)||1;
   const arc=guided?max(0,(i-pin)/(steps-pin)):u;
   const lift=max(4*arc*(1-arc)*bend*(guided?smooth(arc/.12):1),glass+scale*2-rr)/rr;
   x+=(x-cx)*lift;y+=(y-cy)*lift;z+=z*lift
  }
  knots.push([x,y,z])
 }
 // Use the existing tube instance buffer. A flattened cross-section,
 // burnished upper edge and waxed thread all reuse its three render passes.
 const half=scale*(big?1.02:1.04),thick=scale*(big?.41:.63);
 for(let i=0;i<steps;i++){
  const a=knots[i],b=knots[i+1];
  const vx=b[0]-a[0],vy=b[1]-a[1],vz=b[2]-a[2],dl=hypot(vx,vy,vz);
  if(dl<.001)continue;
  const X=vx/dl,Y=vy/dl,Z=vz/dl;
  const hz=hypot(X,Z)||1;
  const L=-Z/hz,N=X/hz;                       // lateral
  const U=-X*Y/hz,V=hz,W=-Z*Y/hz;             // upper edge
  const l=dl*.501+scale*.062;
  emit(tube,[thick*L,l*X,half*U,(a[0]+b[0])*.5,
                  0,l*Y,half*V,(a[1]+b[1])*.5,
            thick*N,l*Z,half*W,(a[2]+b[2])*.5],'653820k');
  const on=(u,h,d)=>[a[0]+vx*u+half*h*U+thick*d*L,a[1]+vy*u+half*h*V,a[2]+vz*u+half*h*W+thick*d*N];
  rod('b77d49k',on(-.02,.92,0),on(1.02,.92,0),scale*(big?.142:.205));
 }
}
function santa(t,kick){
 for(const k of sides){
  const z=13*k;
  push(0,0,z);form(knee,'681723c');pop();
  push(44,-5,z,.44);
  ball('291b1ck',0,0,0,9,15,9);ball('301e1bk',6,-12,0,15,6,8.5,-.32);
  ball('e3ded4f',0,6,0,11,4.35,10);furRing(0,7,0,10,9,4.2,34);
  rod('643a27k',[-6,-2,k*6],[6,-2,k*7],1.7);box(gold,2,-2,k*8,3.1,2.9,.9);pop()
 }
 const lean=.077*gaussian(strokeAge-.34,.21)-.069*gaussian(strokeAge-.79,.31);
 push(-11,9,0,.043+.022*sin(3.1*t)-.11*kick+lean);
 form(parka,red);
 ball('2f1e1bk',4,15,0,32.4,5.4,28.5,-.065);
 box(gold,36,14,0,1.8,5.3,7.5);
 for(const side of sides){
  for(let j=0;j<25;j++){
   const p=a=>[4+32.45*cos(a),15+side*2.65-1.98*cos(a),28.49*sin(a)];
   rod('b68c4ak',p(tau*j/25),p(tau*(j+.63)/25),.25)
  }
 }box('35221dk',38,14,0,.65,3,5.7);
 push(3,0,0,0,0,0,1.02);solid(brim,'d9d6cdf',0,-15,0,1.82,.85,1.61);pop();
 furRing(3,2,0,34.4,29.3,7.5,108);
 for(let i=0;i<4;i++)ball(bright,35-i*1.82,21+i*6,2,1.45);
 ball('e2ded1f',-1,54,0,24,11,26);furRing(-1,57,0,23,25,12,95);
 push(6,71.5,0,-.071+.18*lookDown+.029*sin(t*3.1+.4)-.062*kick-.48*lean,-.53*glance+.052*sin(t*1.9),.05*glance,1.012);
 face(t);pop();
 const hands=[];
 for(const sign of sides){
  const z=sign*24,h=24+3*sign+sin(t*3+sign)*2+kick*7;
  const [lift,release,wrist]=armMotion(sign);
  const elbow=Math.atan2(h-20,32)+.49*lift-.224*release;
  push(0,0,z);emit(sleeve,M,'891628r',1,elbow);pop();
  push(8,20,z,elbow);
  for(let j=0;j<2;j++)for(let i=0;i<22;i++){
   const ring=a=>[19+3.55*j+.22*sin(a*8),10.18*cos(a),10.18*sin(a)];
   rod(j?'ba8c41m':'cea158m',ring(tau*i/22),ring(tau*(i+1)/22),.34)
  }
  for(let i=0;i<12;i++){
   const a=tau*i/12;
   ball('daac61m',20.85,10.22*cos(a),10.22*sin(a),.78)
  }
  push(31,0,0,-PI*.5);
  ball('dedacff',0,0,0,11.4,6,11.4);furRing(0,3,0,11,11,8,52);pop();
  push(34,0,0,wrist,sign*.08*lift,sign*wrist*.52,.91);push(-34,0,0);
  ball('38211ak',43,0,0,9.4,7.4,6.34);
  for(let j=0;j<3;j++)curve('7f4b2dk',.19,[37.1,3-j*3,sign*4],[39,4-j*3,sign*6.4],[44,3.9-j*3,sign*6.92],[46,3-j*3,sign*6.25],6);
  for(let j=0;j<4;j++)ball('482b20k',48.6-.25*j*j,4.2-2.83*j,0,3.5,1.82,6.46-j*.35,-.03*j);
  ball('623e2ck',43,5,-4*sign,6.7,3.3,3,.43);
  curve('ac8460',.38,[39,1,sign*6],[41,2,sign*7],[46,2,sign*7],[50,3,sign*6],9);
  curve('67371fk',1,[39,-5,-sign*3],[49,-7,-sign*4],[50,3,-sign*4],[51,4,-sign*2],9);
  hands.push(at(51,4,-sign*2));pop();pop();pop()
 }
 pop();return hands
}



// The hull and rolled mouldings follow one contour, including the two ends.
function coachSurface(cols,rows,fn,flip=1){
 return mesh(cols,rows,(u,v)=>{
  const d=.0001, a=fn(u+d,v), b=fn(u-d,v), e=fn(u,v+d), f=fn(u,v-d);
  const [x,y,z]=e.map((q,i)=>q-f[i]),[p,q,r]=a.map((value,i)=>value-b[i]);
  const N=[y*r-z*q,z*p-x*r,x*q-y*p],L=Math.hypot(...N)||1;
  return [...fn(u,v),...N.map(n=>flip*n/L)]
 })
}
function coachContour(u,v,inset=0){
 const a=tau*u, c=cos(a), s=sin(a);
 const xx=c/Math.pow(c**8+s**8,.125),zz=s/Math.pow(c**8+s**8,.125);
 const h=-6.5+48*max(0,-xx)**4+32*max(0,xx)**5;
 const x=-5+(85.5+6*v-inset)*xx-2*v;
 const y=-29.5+7*xx**8+(h+29.5-7*xx**8)*v;
 return [x,y,zz*(35+3*v+2.7*sin(PI*v)-inset)]
}
// Double ogee on the outside, carved into the wall rather than painted.
const lacquer=coachSurface(168,34,(u,v)=>{
 const groove=(h,w)=>exp(-(((v-h)/w)**2));
 const relief=.52*groove(.19,.035)+.49*groove(.76,.035)-.38*groove(.27,.044)-.25*groove(.69,.055);
 return coachContour(u,v,-relief)
});
const edgeSnow=coachSurface(256,8,(u,v)=>{
 const a=tau*u,b=tau*v;
 const dust=.16+1.25*sat(.28+.35*sin(a*8)+.33*cos(a*17)+.18*cos(a*57));
 const [x,y,z]=coachContour(u,1,1.35-1.6*dust*cos(b));
 return [x,y+2.01+dust*(.51+.7*sin(b)+.19*cos(a*85+b)),z]
});
const lining=coachSurface(168,8,(u,v)=>coachContour(u,v,3.8),-1);
function hullEdge(level,w,r){
 return coachSurface(168,8,(u,v)=>{
  const a=v*tau,[x,y,z]=coachContour(u,level,r-w*cos(a));
  return [x,y+w*sin(a),z]
 })
}
const coaming=hullEdge(1,2.52,1.3), beads=hullEdge(.86,.64,-.25),
 toe=hullEdge(0,2.35,1.6),fineEdge=hullEdge(.12,.67,-.29);
// Swept runners and their thinner silver contact strips.
function railPoint(u){
 const nodes=[[-113,-34],[-106,-43],[-90,-48],[-68,-49.3],[-31,-49.6],[15,-49.6],[59,-49.6],[80,-48],[96,-43],[109,-33],[114,-21],[112,-12],[105,-7],[98,-9],[96,-15],[99,-19],[103,-17]];
 const seg=u*(nodes.length-1),i=Math.min(nodes.length-2,Math.max(0,Math.floor(seg))),f=seg-i;
 return [0,1].map(k=>{
  const [a,b,c,d]=[-1,0,1,2].map(j=>nodes[Math.max(0,Math.min(nodes.length-1,i+j))][k]);
  return b+.5*f*((c-a)+f*(2*a-5*b+4*c-d+f*(3*b-a-3*c+d)))
 })
}
function railSurface(w,h,drop){
 return coachSurface(124,10,(u,v)=>{
  const [x,y]=railPoint(u),[p,q]=railPoint(u+.0001),dx=p-x,dy=q-y;
  const taper=.32+.68*min(1,min(1-u,u)*12);
  const offset=(taper*h*cos(v*tau)+drop)/Math.hypot(dx,dy);
  return [x-offset*dy,y+offset*dx,w*taper*sin(v*tau)]
 })
}
const blade=railSurface(3.25,2.94,0),glide=railSurface(2.62,.63,-2.74);
const copperTrim='754523m',bronze='906737m',brass='c79751m',inlay='e7cb8fm';
const sackMesh=coachSurface(68,42,(u,v)=>{
 const a=tau*u,b=sin(PI*(.02+.958*v))**.35,neck=exp(-(((v-.783)/.06)**2));
 const gathered=sin(a*9+v*5)+.46*sin(18*a+v*8)+.4*sin(14*a-4*v);
 const fold=gathered*(.52+1.5*v*v)+1.4*cos(3*a+v*7)+.62*cos(6*a-5*v);
 const w=b*(1.025-.26*v)-.38*neck+.17*v**10;
 return [(26*w+fold)*cos(a)-7*v*v,78*v+v**6*(3*sin(a*5)+2*cos(7*a))+.8*b*sin(3*a),(18*w+fold)*sin(a)]
});
// A flattened, twisting strip for each loop of satin ribbon.
const bowLoop=coachSurface(30,8,(u,v)=>{
 const a=tau*u,h=tau*v;
 const w=1.36*cos(h),d=.22*sin(h);
 return [5.1-5.1*cos(a)+d*cos(a),3.7*sin(a)+3.6*(1-cos(a))+w*sin(a*.5)+d*sin(a),w*cos(a*.5)+.8*sin(a*2)]
});
function wrappedBox(x,y,z,w,h,d,paper,trim,roll,yaw){
 push(x,y,z,roll,yaw);
 box(paper,0,0,0,w,h,d);
 box('37251dk',0,h-3,0,w+.12,.27,d+.12);
 box(paper,0,h-1.42,0,w+.42,1.42,d+.42);
 box(trim,0,h-2.85,0,w+.45,.22,d+.45);
 box(trim,0,0,0,1.54,h+.18,d+.56);box(trim,0,0,0,w+.56,h+.22,1.5);
 for(const sign of sides){
  for(const k of sides){
   const X=k*w*.56,Z=sign*(d+.1);
   for(let j=0;j<3;j++){
    const yy=-h+3+j*(h-3)*.84;
    rod(trim,[X,yy-1.43,Z],[X,yy+1.43,Z],.23);
    rod(trim,[X-1,yy,Z],[X+1,yy,Z],.21)
   }
  }
  push(0,h+.5,0,-.13,sign>0?.09:PI+.2,sign*.15,.83);
  form(bowLoop,trim);pop()
 }
 ball(trim,0,h+1.5,0,2.05,1.5,2);
 pop()
}
function giftSack(sign,t){
 push(-69,-15,sign*16,-.023*sign+.012*sin(3*t),sign*.11,0,sign===1?1:.925);
 form(sackMesh,sign===1?'926333c':'b4814ac');
 ball('412414c',-6,75,0,10,1.3,7);
 for(let j=0;j<3;j++){
  const y=59.9+1.2*j;
  ball(j===1?'7e4c28c':'c79e5cc',-4.3,y,0,10.8,1.05,7.8,.019*j)
 }
 for(const k of sides){
  const z=sign*9;
  curve('cea262c',.67,[-4,62,z],[-4+k*14,71,z],[-4+k*18,53,z+sign*2],[-4,62,z],9);
  const a=[k*7,42+k*5,18*sign];
  twig('af803dc',.72,.44,[-4,62,z],[k*8,57,15*sign],[k*10,50,16*sign],a,9);
  rod('cea262c',a,[a[0],a[1]-3,a[2]],.56,1.5)
 }
 pop()
}
// A repoussé star, carved leaves and tapering stems in an ogee moulding.
function sideCarving(sign){
 const z=sign*40;
 ball('4a2316w',-4,-17.5,z,11.3,11.1,2.26);
 ball(brass,-4,-17.5,z+sign*.65,10.5,10.5,2);
 ball('172c36m',-4,-17.5,z+sign*1.25,9.25,9.25,1.9);
 for(let i=0;i<16;i++){
  const a=tau*i/16,r=i%2?4.6:i%4?6.2:8.7;
  rod(i%2?bronze:inlay,[-4,-17.5,z+sign*3.12],[-4+r*cos(a),-17.5+r*sin(a),z+sign*3.05],i%2?.41:1.04,.08);
  ball(brass,-4+9.57*cos(a),-17.5+9.57*sin(a),z+sign*1.67,.43)
 }
 ball(bright,-4,-17.5,z+sign*3.55,1.82);
 for(const k of sides){
  const P=(x,y,d=0)=>[-4+k*x,y,z+sign*d];
  twig('542515w',2.24,1.32,P(9,-17,-.62),P(36,-2,-.77),P(58,-33,-.74),P(70,-2,-1.7),19);
  twig(brass,1.1,.64,P(9,-17,.92),P(36,-2,.92),P(58,-33,.9),P(70,-2,-.27),19);
  twig(inlay,.71,.39,P(70,-2,-.27),P(71,8,-.81),P(57,-1),P(65,-5),12);
  twig(brass,.85,.39,P(25,-13),P(41,-29),P(52,-15),P(43,-17),10);
  for(let j=0;j<6;j++){
   const x=12+j*4;
   ball(j%2?brass:inlay,...P(x,-20+1.14*sin(j*.7),.38),2.78,.74,.57,.53*k)
  }
  for(let j=0;j<5;j++){
   const x=47+4.4*j,y=-15.5+.41*j*j;
   ball(j%2?bronze:brass,...P(x,y,.23),3.45,1.06,.74,k*(.61+.16*j));
   ball(inlay,...P(x,y,.82),2.67,.19,.3,k*(.61+.16*j))
  }
  for(let j=0;j<8;j++)ball(bronze,...P(15+j*6.2,-24.5,-1.3),.59);
  // Forged supports, through bolts and their flared attachment plates.
  const zz=sign*32;
  curve('51321cw',2.86,[k*60,-26,zz],[k*53,-41,zz],[k*74,-42,zz],[k*73,-49,zz],10);
  twig(brass,1.78,1.03,[k*59,-27,zz],[k*52,-34,zz],[k*25,-51,zz],[k*12,-49,zz],12);
  twig(bronze,1.05,.51,[k*61,-42,zz],[k*60,-50,zz],[k*43,-49,zz],[k*49,-41,zz],10);
  box(copperTrim,k*60,-29,zz,7,1.71,3.8);
  box('523925m',k*71,-46.17,zz,6.1,1.46,3.8);
  for(const d of sides)ball(inlay,k*71+d*3,-46.17,zz+sign*3.8,.87)
 }
 push(0,0,sign*32);form(blade,'624129w');form(glide,'8996a0m');
 let prev;
 for(let j=0;j<=60;j++){
  const [x,y]=railPoint(j/60),p=[x,y,3.15*sign*(.32+.68*min(1,j/5,(60-j)/5))];
  if(j)rod(brass,prev,p,.59);
  prev=p
 }
 ball(brass,103,-17,0,1.86);ball(brass,-113,-34,0,1.4);pop()
}
// The translucent air sits on the existing layer underneath the opaque
// model. Orient it to the projected cage and fade under the broad caps.
const paneUp=[];
const paneLoc=[0,1,2].map(i=>uni('toPane['+i+']'));
const uOtherBow=uni('otherBow'),uCoachAxes=uni('toCoach'),uCoachOrigin=uni('coachOrigin');
// Upload the inverse of the current rigid pose, including its uniform scale.
// GLSL reads columns, M stores rows. This transpose follows the swing exactly.
function lampAxes(loc,index){
 if(index!==undefined)paneUp[index]=[M[1],M[5],M[9]];
 const k=1/(M[0]*M[0]+M[1]*M[1]+M[2]*M[2]);
 gl.uniformMatrix3fv(loc,false,[M[0]*k,M[1]*k,M[2]*k,M[4]*k,M[5]*k,M[6]*k,M[8]*k,M[9]*k,M[10]*k])
}
function brassLamp(t,side,kick){
 const z=side*33;
 curve(copperTrim,1.06,[82,18,z],[86,42,z],[111,44,z],[105,32,z],15);
 twig(brass,.9,.42,[84,23,z],[94,26,z],[92,40,z],[99,36,z],8);
 ball(brass,105,32,z,1.4);
 push(105,32,z,.11*sin(4*t+side*.4)+kick*.16,0,.065*sin(3*t));
 rod('40261dm',[0,0,0],[0,-5,0],.64);
 ball(brass,0,-4,0,2.2,1.24,2.2);
 rod('4a3120m',[0,-8,0],[0,-4,0],6.42,1.9);
 ball(brass,0,-8,0,6.8,.64,6.8);
 rod('f6ae57g',[0,-20,0],[0,-8,0],4.45,5.25);
 ball('ffebabl',0,-14,0,1.61,4.52,1.61);
 for(let i=0;i<8;i++){
  const a=tau*i/8,C=cos(a),S=sin(a);
  rod('452717m',[5.53*C,-8,5.53*S],[4.83*C,-20,4.83*S],.37);
  rod(bronze,[6.25*C,-7.9,6.25*S],[2*C,-4,2*S],.31);
  ball('dfe6efs',4.53*C,-6.23,4.53*S,1.37,.36,1.39)
 }
 ball(brass,0,-20,0,5.7,.77,5.7);
 rod('4e2c1cm',[0,-23,0],[0,-20,0],1.2,5.17);ball(bronze,0,-23,0,1.26);
 const centre=at(0,-14,0);
 const index=side<0?0:1;lampAxes(paneLoc[index],index);
 if(side>0)gl.uniform3fv(uOtherBow,centre);
 pop();return centre
}
// Fixed forged arm, two braces and a short pivoting brass pendant.
// Only the pendant moves. Its world-space centre drives both light passes.
const uRearLamp=uni('rearLampPosition');
function sternLantern(t,kick){
 const patina='644324m',lip='e6ba71m',column='966332m';
 for(const side of sides){
  const z=side*12;
  ball(patina,-98.5,40,z,2.4,2.7,3.8);
  ball(lip,-100.7,40,z,.65,.95,.95);
  twig(column,1.52,1.03,[-99,40,z],[-112,40,z],[-118,47,side*3],[-131,43,0],10)
 }
 curve(patina,1.8,[-97,28,0],[-107,30,0],[-109,43,0],[-119,44,0],10);
 curve(brass,1.41,[-119,44,0],[-129,45,0],[-136,45,0],[-136,39,0],10);
 twig(column,1.03,.59,[-108,36,0],[-111,47,0],[-123,28,0],[-114,34,0],13);
 ball(lip,-136,39,0,2.26,1.74,2.26);
 // Small forced swing and a delayed response to a lift. Joint at the hook.
 const swing=.082*sin(3.57*t-.48)+.018*sin(2.12*t)+.088*kick;
 push(-136,39,0,swing,0,.026*sin(2.83*t+.31));
 for(let i=0;i<2;i++){
  const y=-3.05-i*4.01;
  push(0,y,0,0,i*PI*.5);
  for(let j=0;j<10;j++){
   const loop=a=>[1.46*cos(a),2.51*sin(a),0];
   rod(brass,loop(tau*j/10),loop(tau*(j+1)/10),.45)
  }
  pop()
 }
 push(0,-90,0);
 const post=(c,y,h,a,b=a)=>rod(c,[0,y,0],[0,y+h,0],a,b);
 post(patina,45,3.7,3.5,8.7);
 ball(brass,0,45,0,4.1,.94,4.1);
 ball('f6ae57g',0,44.5,0,2.9,1.01,2.9);
 post(brass,47,1.9,8.8,9.3);
 ball(lip,0,49,0,9.6,.95,9.6);
 // Tapered amber glazing, broad light inside a dark brass lattice.
 post('ec9535g',49,18,7.44,8.16);
 const centre=at(0,58,0);lampAxes(paneLoc[2],2);
 for(let i=0;i<8;i++){
  const a=tau*(i+.5)/8,c=cos(a),s=sin(a);
  const point=(r,y)=>[r*c,y,r*s];
  rod(patina,point(7.7,49),point(8.42,67),.65,.71);
  for(const y of [50,66])ball(brass,...point(y===50?7.8:8.5,y),.91);
  rod(brass,point(10.3,68.6),point(3.2,75.2),.42,.25);
  ball('dfe6efs',...point(7.42,71.8),1.54,.56,1.49)
 }
 post(patina,66.8,1.6,10.05,10.79);
 ball(lip,0,68.5,0,11.02,.92,11.02);
 post(column,68.6,6.6,10.23,3.0);
 post(patina,75,2.3,3.24,2.71);
 ball(brass,0,77.4,0,3.65,1.04,3.65);
 ball(lip,0,79.7,0,1.83,2.71,1.83);
 pop();pop();
 return centre
}
function coach(t,kick){
 lampAxes(uCoachAxes);gl.uniform3fv(uCoachOrigin,at(0,0,0));
 form(lacquer,'711427w');form(lining,'3f1e1ak');
 form(coaming,bronze);form(beads,inlay);form(toe,'512c1bw');form(fineEdge,brass);
 form(edgeSnow,'d7e3eds');
 box('422018w',-4,-24,0,76,4,32);
 box('48251bk',-12,-6,0,29,9,29);
 push(-39,14,0,.16);box('47231bk',0,0,0,4.9,26.8,30);
 for(const k of sides){
  ball('65321ck',0,0,k*29,6.5,27,3.78);
  for(let j=0;j<10;j++)ball(bronze,0,-21+j*5,k*32.72,.75)
 }
 ball('60301fk',0,24,0,6.4,6,31);pop();
 const hands=santa(t,kick);
 let lamp,starboard;
 for(const sign of sides){
  giftSack(sign,t);sideCarving(sign);
  const centre=brassLamp(t,sign,kick);
  if(sign===-1)lamp=centre;else starboard=centre
 }
 wrappedBox(-57,57,-8,12,11,12,'19493ac',brass,-.1,.13);
 wrappedBox(-84,58,8,13,11,12,'962d22c',inlay,.1,-.12);
 wrappedBox(-74,77,2,10,8,10,'20364cc',brass,-.1,.18);
 return {hands,lamp,starboard,rearLamp:sternLantern(t,kick)}
}

// Coloured swept surfaces. Geometry and vertex colours are shared by all
// animals. A single transform per instance is uploaded in the shadow pass.
function deerSurfaces(){
 const verts=[],triangles=[];
 function patch(cols,rows,sample,colour,flip=1){
  const first=verts.length/10;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const u=i/cols,v=j/rows,d=.00012,up=sample(u+d,v),um=sample(u-d,v),vp=sample(u,v+d),vm=sample(u,v-d);
   const [x,y,z]=up.map((p,k)=>p-um[k]),[a,b,c]=vp.map((p,k)=>p-vm[k]);
   const nx=y*c-z*b,ny=z*a-x*c,nz=x*b-y*a,f=flip/(hypot(nx,ny,nz)||1);
   verts.push(...sample(u,v),nx*f,ny*f,nz*f,...colour(u,v));
   if(i*j){
    const k=first+j*(cols+1)+i;
    triangles.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1)
   }
  }
 }
 function finish(){
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const buffer=(type,data)=>{const b=gl.createBuffer();gl.bindBuffer(type,b);gl.bufferData(type,data,gl.STATIC_DRAW);return b};
  function attr(i,n,stride,off,inst){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,off*4);gl.vertexAttribDivisor(i,inst)}
  buffer(gl.ARRAY_BUFFER,new Float32Array(verts));
  attr(0,3,10,0,0);attr(1,3,10,3,0);attr(5,4,10,6,0);
  buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(triangles));
  const transforms=new Float32Array(14*16),instances=buffer(gl.ARRAY_BUFFER,transforms.byteLength);
  for(let i=0;i<3;i++)attr(i+2,4,14,4*i,1);
  attr(6,2,14,12,1);
  const length=triangles.length;
  const item={k:0,draw(upload){
   gl.bindVertexArray(vao);
   if(upload===true){
    gl.bindBuffer(gl.ARRAY_BUFFER,instances);gl.bufferSubData(gl.ARRAY_BUFFER,0,transforms,0,item.k*14)
   }
   gl.drawElementsInstanced(gl.TRIANGLES,length,gl.UNSIGNED_SHORT,0,item.k);
   if(upload===false)item.k=0
  }};
  batches.push(item);
  return ()=>{const i=item.k++*14;transforms.set(M,i);transforms[i+12]=transforms[i+13]=1}
 }
 return {patch,finish}
}
function deerInterpolate(knots,t){
 const last=knots.length-1,seg=sat(t)*last,i=Math.min(last-1,Math.floor(seg)),u=seg-i;
 const a=knots[max(0,i-1)],b=knots[i],c=knots[i+1],d=knots[min(i+2,last)];
 return b.map((x,j)=>x+.5*u*(c[j]-a[j]+u*(2*a[j]-5*x+4*c[j]-d[j]+u*(3*x-a[j]-3*c[j]+d[j]))))
}
// Continuous bone with a palm on the crown and a single asymmetrical brow shovel.
// Each station stores x, y, lateral offset, radius, thickness and bone tone.
function makeAntler(side){
 const {patch,finish}=deerSurfaces();
 function growth(rows,cols=10){
  function point(u,v){
   const [x,y,z,r,w]=deerInterpolate(rows,v);
   const [a,b,c]=deerInterpolate(rows,v-.001),[d,e,f]=deerInterpolate(rows,v+.001);
   const dx=d-a,dy=e-b,dz=f-c,q=hypot(dx,dy)||1,L=hypot(dx,dy,dz)||1;
   const R=max(.014,r)*cos(u*tau),W=max(.014,w)*sin(u*tau);
   return [x-dy*R/q-dx*dz*W/(q*L),y+dx*R/q-dy*dz*W/(q*L),side*(z+W*q/L)]
  }
  patch(cols,(rows.length-1)*5,point,(u,v)=>{
   const tone=deerInterpolate(rows,v)[5]+.02*cos(u*18.85+v*2);
   return [.32+.56*tone,.21+.61*tone,.132+.55*tone,0]
  },side)
 }
 growth([[0,-1,0,2,2,.07],[-2,5,1,1.96,1.94,.11],[-7,10.6,2.4,1.74,1.71,.16],[-13,13.3,3,1.73,1.52,.24],[-20,15.8,4,1.8,1.47,.31],[-27,19,6,1.53,1.35,.35],[-32,24.5,7.2,1.37,1.24,.39],[-33,29,8,1.6,1.36,.45],[-32,33,8.5,2.8,1.12,.52],[-29,36.3,9,4.27,1.06,.62],[-26,38.5,9.3,3.54,.8,.69],[-23,39.4,9.8,1.34,.38,.77],[-19.8,41.5,10,.05,.04,.96]],16);
 growth([[-32,24,7,1.25,1.12,.4],[-36.5,28,8,.95,.9,.52],[-39,33,8.6,.59,.56,.67],[-41,37,8.4,.035,.03,.93]]);
 growth([[-32.5,34,8.5,1.38,.8,.57],[-33,38.5,8.1,.94,.71,.67],[-34,41.3,7.9,.61,.49,.79],[-32,46,8,.035,.03,.98]]);
 growth([[-30,35.6,9,1.46,1,.6],[-29,40,9.2,1.04,.82,.72],[-27.8,44,9.7,.67,.59,.82],[-24,47.3,10,.035,.04,.99]]);
 growth([[-27,36.5,9.2,1.54,.92,.62],[-25,40.5,9.6,.9,.78,.74],[-23,43,9.8,.57,.53,.85],[-20,44.7,10,.04,.04,.98]]);
 growth([[-19,15.55,4,1.21,1.14,.28],[-19.6,20,5,1.13,1.06,.39],[-17,25,5.5,.83,.8,.52],[-16,29,6,.47,.45,.69],[-14,33.1,7,.04,.03,.91]]);
 growth([[-19.45,21,5,.96,.85,.39],[-22,25,6,.62,.56,.61],[-22,30,7,.04,.03,.92]]);
 growth([[-3,6.6,1,1.46,1.22,.14],[2,10.2,2,1.25,1.13,.37],[7.3,12,3,1.36,.96,.46],[11.3,16,3.6,.93,.8,.64],[13,21,3.3,.57,.45,.81],[16,23,3,.04,.03,.99]]);
 growth([[6,11.6,2.6,.97,.87,.49],[6.5,16,2.8,.7,.69,.66],[9,21,3,.03,.03,.96]]);
 if(side===-1){
  growth([[-1,4,0,1.4,1.26,.17],[4,6,-1,1.2,1.05,.34],[8,6,-2,1.5,.95,.55],[12,6,-2,2.7,.81,.65],[15.2,6.4,-2,2.2,.65,.76],[18,7.2,-2,.06,.05,.93]]);
  for(let i=-1;i<=1;i++)growth([[13,6+i*1.73,-2,.84,.68,.68],[16.4,6.8+i*2.15,-1.85,.56,.5,.81],[20+i*1.6,8+i*3,-1.5,.04,.03,.98]])
 }
 return finish()
}
const castRacks=[makeAntler(-1),makeAntler(1)];
function rack(k,id=0){
 const s=seed(307+id*3+k),h=seed(209+id*3+k);
 push(-1,7,4.7*k,.12*(s-.5),k*(.09+.18*s),k*(.19+.13*h),.93+.2*h);
 ball('75543d',0,.9,0,2.4,2.2,2);
 castRacks[k>0?1:0]();
 pop()
}
// In model space the nose is +X. The lower part of the hoof path travels towards -X.
// Stance, push-off, tucked recovery, forward extension and landing. Smooth periodic cubic.
const foreTrack=[[22,-40],[13,-44],[2,-46],[-10,-44],[-22,-39],[-28,-30],[-23,-21],[-9,-17],[8,-18],[25,-22],[33,-28],[30,-34]];
const hindTrack=[[18,-40],[9,-44],[-2,-46],[-15,-44],[-27,-39],[-34,-31],[-30,-23],[-16,-19],[1,-19],[16,-22],[24,-28],[23,-35]];
function hoofPath(phase,front){
 const list=front?foreTrack:hindTrack,n=list.length,q=(phase/tau%1+1)%1*n,i=Math.floor(q),s=q-i;
 return [0,1].map(d=>{
  const [a,b,c,e]=[-1,0,1,2].map(j=>list[(i+j+n)%n][d]);
  return b+.5*s*(c-a+s*(2*a-5*b+4*c-e+s*(3*b-a-3*c+e)))
 })
}
function joint(A,B,l1,l2,bend){
 const dx=B[0]-A[0],dy=B[1]-A[1],d=hypot(dx,dy),along=(d*d+l1*l1-l2*l2)/(2*d);
 const h=bend*sqrt(max(.02,l1*l1-along*along));
 return [A[0]+(along*dx-h*dy)/d,A[1]+(along*dy+h*dx)/d,A[2]]
}
function legPose(k,front,p){
 const [dx,y]=hoofPath(p,front),x=front?22:-24,z=k*(front?7.1:7.45);
 const root=[x,front?6:5,z],hoof=[x+dx,y,z];
 if(soleContact)soleContact(hoof,p);
 const flex=smooth((y+42)/24),theta=(front?-.31:.61)+dx*.016+flex*(front?.19:.29);
 const elbow=[x+17*sin(theta),root[1]-17*cos(theta),z];
 const mid=joint(elbow,hoof,front?18:20,front?21:22,front?1:-1);
 const ankle=mid.map((v,i)=>.27*v+.73*hoof[i]);
 return {root,elbow,mid,ankle,hoof,flex}
}
// Dynamic quadrilateral skin. Smooth sections continue across elbow, carpus,
// fetlock and pastern. One vertex upload per team member, reused for shadows.
const limbSkins=[];
function newLimbSkin(){
 const cols=16,rows=22,vertices=new Float32Array(4*rows*cols*10),idx=[];
 const cosA=[],sinA=[];
 for(let i=0;i<cols;i++){cosA.push(cos(i*tau/cols));sinA.push(sin(i*tau/cols))}
 for(let l=0;l<4;l++)for(let j=1;j<rows;j++)for(let i=0;i<cols;i++){
  const a=(l*rows+j)*cols+i,b=a-i+(i+1)%cols;
  idx.push(a-cols,a,b-cols,b-cols,a,b)
 }
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 function bind(type,data){const b=gl.createBuffer();gl.bindBuffer(type,b);gl.bufferData(type,data,gl.DYNAMIC_DRAW);return b}
 function attr(i,n,stride,off,inst){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,off*4);gl.vertexAttribDivisor(i,inst)}
 const vertexBuffer=bind(gl.ARRAY_BUFFER,vertices.byteLength);
 attr(0,3,10,0,0);attr(1,3,10,3,0);attr(5,4,10,6,0);
 const transforms=new Float32Array(14);transforms[12]=transforms[13]=1;
 const matrixBuffer=bind(gl.ARRAY_BUFFER,transforms.byteLength);
 for(let i=0;i<3;i++)attr(i+2,4,14,4*i,1);
 attr(6,2,14,12,1);
 bind(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx));
 let count=0;
 const skin={k:0,draw(upload){
  gl.bindVertexArray(vao);
  if(upload===true){
   gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices);
   gl.bindBuffer(gl.ARRAY_BUFFER,matrixBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,transforms)
  }
  gl.drawElementsInstanced(gl.TRIANGLES,idx.length,gl.UNSIGNED_SHORT,0,1);
  if(!upload){skin.k=0;count=0}
 },add(front,root,E,K,F,H,coat){
  skin.k=1;transforms.set(M);
  const number=parseInt(coat.slice(0,6),16),base=[(number>>16)/255,(number>>8&255)/255,(number&255)/255];
  const shade=(s)=>base.map(x=>x*s),brown=[.24,.18,.154],cream=[.81,.75,.66];
  const start=count++*cols*rows*10;
  let j=0;
  function ring(A,B,t,r,w,clr,shift=0){
   const dx=B[0]-A[0],dy=B[1]-A[1],d=hypot(dx,dy)||1;
   const x=A[0]+t*dx,y=A[1]+t*dy,z=A[2];
   for(let i=0;i<cols;i++){
    const f=cosA[i]*r+shift,g=sinA[i]*w;
    const k=start+(j*cols+i)*10;
    vertices[k]=x-f*dy/d;vertices[k+1]=y+f*dx/d;vertices[k+2]=z+g;
    vertices[k+6]=clr[0];vertices[k+7]=clr[1];vertices[k+8]=clr[2];vertices[k+9]=3
   }
   j++
  }
  const r=front?7.2:9.55,w=front?5.8:6.25;
  ring(root,E,-.55,1,1,base);
  ring(root,E,-.32,r*.75,w*.64,base);
  ring(root,E,.02,r,w*.91,base);
  ring(root,E,.28,r*1.03,w,base,front?1:-1);
  ring(root,E,.5,r*.88,w*.97,shade(.98),front?.9:-1.6);
  ring(root,E,.73,r*.73,w*.79,shade(.97),-.65);
  ring(root,E,.91,r*.56,w*.68,base);
  ring(E,K,.06,front?4.7:5.7,front?3.9:4.7,base);
  ring(E,K,.24,front?4.34:5.2,front?3.6:4,shade(.92),-.65);
  ring(E,K,.43,front?3.65:4.3,3.21,shade(.84),-.57);
  ring(E,K,.68,2.45,2.38,shade(.76),-.3);
  ring(E,K,.85,2.16,1.97,brown);
  ring(E,K,.96,2.44,2.12,brown,front?.12:-.61);
  ring(K,F,.09,front?2.36:2.52,2.03,brown,front?.07:-.45);
  ring(K,F,.24,1.91,1.77,brown);
  ring(K,F,.47,1.66,1.49,brown);
  ring(K,F,.68,1.55,1.46,shade(.84));
  ring(K,F,.83,1.68,1.56,shade(1.11));
  ring(K,F,.97,2.12,1.92,cream,-.27);
  ring(F,H,.28,2.04,1.9,cream,-.31);
  ring(F,H,.69,1.85,1.68,cream);
  ring(F,H,1.13,2.58,2.2,cream);
  // Fair the longitudinal curves at the stifle and hock. Each sample
  // is a section of the same skin, the IK chain and footfall are unchanged.
  const stride=10*cols;
  for(let pass=0;pass<4;pass++){
   for(let i=0;i<cols;i++)for(let axis=0;axis<3;axis++){
    let k=start+i*10+axis+stride*3,previous=vertices[k-stride];
    for(let row=3;row<=16;row++,k+=stride){
     const current=vertices[k];
     const amount=(row>=5&&row<=8||row>=11&&row<=14)?.236:.071;
     vertices[k]=current+amount*(previous+vertices[k+stride]-2*current);
     previous=current
    }
   }
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const k=start+(j*cols+i)*10;
   const a=k+(i? -1:cols-1)*10,b=k+(i===cols-1?1-cols:1)*10;
   const c=j?k-10*cols:k,d=j===rows-1?k:k+10*cols;
   const dx=vertices[b]-vertices[a],dy=vertices[b+1]-vertices[a+1],dz=vertices[b+2]-vertices[a+2];
   const tx=vertices[d]-vertices[c],ty=vertices[d+1]-vertices[c+1],tz=vertices[d+2]-vertices[c+2];
   const nx=dy*tz-dz*ty,ny=dz*tx-dx*tz,nz=dx*ty-dy*tx;
   const L=1/(hypot(nx,ny,nz)||1);vertices[k+3]=nx*L;vertices[k+4]=ny*L;vertices[k+5]=nz*L
  }
 }};
 batches.push(skin);return skin
}
function limb(k,front,p,coat,id){
 const {root,elbow,mid,ankle,hoof,flex}=legPose(k,front,p);
 (limbSkins[id]??=newLimbSkin()).add(front,root,elbow,mid,ankle,hoof,coat);
 push(...hoof,-.04-.62*flex+.11*sin(p));
 for(const side of sides){
  ball('362f2ck',.64,-1.74,side*1.25,3.9,2.46,1.43,-.18,.09*side);
  ball('544638k',1.18,-3.3,side*1.31,3.82,.73,1.5,-.05,.1*side);
  ball('473b32k',-1.95,1.38,side*1.1,.86,1.75,.85,.39)
 }
 pop()
}
// Winter coat. The same section table locates individual guard hairs,
// girth and traces on the physical surface of each sculpted volume.
const deerBarrel=[[-40,7,0,.2,.3],[-38,6,0,8,7.6],[-34,5.2,0,12.6,11.65],[-26,4.7,0,15,13.8],[-17,4.3,0,13.6,12.2],[-9,3.8,0,14.4,12.9],[0,2.4,0,15.7,13.8],[11,2,0,17.4,14],[19,3.8,0,18.3,13.8],[27,4.4,0,15.8,11.8],[32,5.5,0,11.55,9],[35,7,0,5,4],[36,9,0,.2,.3]];
const deerRuff=[[-15,5,0,.25,.3],[-12,6,0,7.9,8],[-8,6,0,11.7,10.4],[0,5,0,15.3,12.4],[8,6.6,0,16.3,12.2],[15,11.6,0,12.9,10.6],[20,15,0,10.6,9.3],[25,17.6,0,8.35,8.13],[29,19.5,0,7.1,7.35],[32,20,0,5,6.2],[34,20,0,.4,.5]];
const deerFace=[[-10,1,0,.3,.4],[-8,1,0,6.8,6.9],[-4,.3,0,9.15,8.5],[1,.65,0,9.8,8.15],[5,1.8,0,8.6,7.9],[9,1.7,0,6.4,6.8],[12,1.35,0,5.72,5.85],[16,.95,0,5.3,5.21],[20,.35,0,5.4,5.4],[23,.05,0,5.12,5.62],[25,-.2,0,4.1,4.96],[27,-.55,0,3.1,3.5],[27.65,-.6,0,.15,.3]];
const reindeerBody=loft(deerBarrel,false,19,.003,32),stagHead=loft(deerFace,false,12,.003,32);
const muzzlePad=loft([[20.7,2,0,.1,.24],[22,1.6,0,2.9,3.8],[24.8,1.1,0,3.63,5.49],[27,.6,0,3.22,5.1],[28,.35,0,2.52,4.2],[28.6,.15,0,.3,.42]],false,8,.014,24);
const underJaw=loft([[2,-5.7,0,.35,.3],[7,-5.2,0,2.6,5],[14,-4.55,0,2,4.61],[21,-4.85,0,1.86,5.1],[25,-4.49,0,1.74,4.15],[27,-4.12,0,.25,.35]],false,7,.009,18);
const earBase=loft([[-15,.1,0,.12,.15],[-13,.55,0,2.09,1],[-9,.78,0,3.55,1.58],[-6,.48,0,3.77,1.8],[-3,0,0,2.9,1.39],[0,0,0,1,.96]],false,0,0,20);
function peltPoint(table,v,a,r=0){
 let k=1;while(k<table.length-1&&table[k][0]<v)k++;
 const l=table[k-1],m=table[k],f=sat((v-l[0])/(m[0]-l[0]));
 const x=l[1]+(m[1]-l[1])*f+(l[3]+(m[3]-l[3])*f+r)*cos(a);
 const z=(l[4]+(m[4]-l[4])*f+r)*sin(a);
 return table===deerRuff?[x,v,z]:[v,x,z]
}
// The nape has almost the same dark undercoat as the shoulder. Chest
// and throat brighten gradually across the same three-dimensional surface.
const drawWinterNeck=(()=>{
 const {patch,finish}=deerSurfaces();
 const outline=(u,v)=>{
  const [y,x,z,r,w]=deerInterpolate(deerRuff,v);
  const a=u*tau,fur=.1*sin(a*22+v*6)+.07*sin(a*31-v*9);
  return [x+cos(a)*(r+fur),y,z+sin(a)*(w+fur)]
 };
 patch(56,44,outline,(u,v)=>{
  const a=u*tau,x=cos(a),y=deerInterpolate(deerRuff,v)[0];
  const pattern=.035*sin(a*15+v*4)+.04*sin(a*23+v*5);
  const tone=smooth((x+.48+pattern)*.88)*smooth((y+13)/20);
  return [.455+.37*tone,.339+.43*tone,.277+.413*tone,3]
 },-1);
 return finish()
})();
const peltCache=new Map();
function makeWinterHair(table,n){
 const hairs=[],neck=table===deerRuff,face=table===deerFace;
 for(let i=0;i<n;i++){
  const t=seed(i+50),h=seed(i+262),j=seed(i+182);
  const a=(neck?.77:1)*tau*(seed(i+2)-.5),front=cos(a),side=sin(a);
  const v=neck? -10+t*39:face?-7+t*31:-37+t*68;
  const A=peltPoint(table,v,a,-.21);
  const breast=neck?smooth((front+.4)/1.23):0;
  const lng=neck?1.2+1.7*h+breast*(1.9+j*2.7):face?.47+.84*h:.89+1.41*h;
  const color=neck? (front>.34-.015*v+.34*(j-.5)?3:front>-.3?2:1):face?(v>13||front<-.5?1:0):v<-34?3:front<-.71+.22*j?2:front>.78?0:1;
  const w=(h-.5)*.5,dx=neck?-.42:-.8,dy=neck?-.89:-.32,d=neck?.72+.54*j:face?.42:.42+.22*j;
  const pos=(u,o,s)=>{
   const step=lng*u;
   return [A[0]+step*dx+(neck?front*o*d:0),A[1]+step*dy+(!neck?front*o*d:0),A[2]+side*o*d+s*w]
  };
  hairs.push([A,pos(.24,.84,.13),pos(.69,1.17,.92),pos(1,.76,1),(.066+.065*j)*(face?.57:1),color,i%4])
 }
 return hairs
}
const winterColors=[['44342af','634736f','78604bf','493930f'],['97806bf','6d5b4df','ae9274f','685041f'],['ab9986f','a39381f','93816ff','816b58f'],['d5cab5f','ccbcabf','bdb19bf','ad967ef']];
function winterHair(table,n){
 if(typeof filament!=='function')return;
 if(!peltCache.has(n))peltCache.set(n,makeWinterHair(table,n));
 for(const [a,b,c,d,r,u,v] of peltCache.get(n))filament(a,b,c,d,r,winterColors[u][v])
}
const collarHide='54201ck',traceHide='3a221bk',welt='9d6644k',bellCopper='c27e3am',bellLip='e1ad62m';
function yoke(a,r=0){
 const y=14.5-8.65*cos(a);
 return peltPoint(deerRuff,y,a,1.28+r)
}
function girth(a,r=0){return peltPoint(deerBarrel,-9+1.25*cos(a),a,.53+r)}
function noseband(a,r=0){return peltPoint(deerFace,16-.31*cos(a),a,.41+r)}
function hideStrip(fn,width,axis){
 return mesh(40,8,(u,v)=>{
  const a=u*tau,b=v*tau;
  const p=fn(a,.49*sin(b));
  p[axis]+=width*(cos(b)>=0?1:-1)*abs(cos(b))**.45;
  const n=axis===1?[cos(a)*sin(b),cos(b),sin(a)*sin(b)]:[cos(b),cos(a)*sin(b),sin(a)*sin(b)];
  return [...p,...n]
 })
}
const bellyBand=hideStrip(girth,2.13,0),yokeBand=hideStrip(yoke,2.47,1),noseBand=hideStrip(noseband,1.07,0);
function bandSeams(fn,width,axis,segments){
 for(const k of sides){
  let last;
  for(let i=0;i<=segments;i++){
   const p=fn(tau*i/segments,.42);p[axis]+=width*k;
   if(last)rod(welt,last,p,.18);
   last=p
  }
 }
}
function harness(k){
 let last,prior;
 for(let i=0;i<=23;i++){
  const x=-33+i*2.7;
  const a=k*(1.59-.105*cos(i*.25));
  const P=peltPoint(deerBarrel,x,a,.95);
  if(x<-15)P[2]=k*max(14.55-.064*abs(x+20),abs(P[2]));
  if(x>15)P[2]=k*max(14.8-.11*(x-15),abs(P[2]));
  const seam=[P[0],P[1]+.84,P[2]+k*.65];
  if(last){rod(traceHide,last,P,1.22);rod(welt,prior,seam,.21)}
  if(i%3===0)ball(bellLip,P[0],P[1],P[2]+k*1.14,.42);
  last=P;prior=seam
 }
 const z=k*15.3;
 for(let d of sides){
  rod(bellCopper,[-9+d*2.68,.54,z],[-9+d*2.68,6.94,z],.41);
  rod(bellCopper,[-12,3.74+d*3.1,z],[-6,3.74+d*3.1,z],.48)
 }
 rod(bellLip,[-9,3.74,z],[-6.3,3.74,z],.31);
}
function jingler(x,y,z,k,a,r){
 push(x,y,z,a,0,.09*k,r);
 rod(bellCopper,[0,0,0],[0,-2.36,0],.42);
 ball(bellCopper,0,-1.23,0,.93,1.17,.67);
 ball('4b2718',0,-1.23,k*.55,.46,.61,.23);
 ball('ad592bm',0,-4,0,2.15,2.25,2.15);
 ball(bellLip,0,-3.85,0,2.32,.22,2.32);
 for(const side of sides)ball('331916',side*.87,-4.64,k*1.8,.34,.36,.33);
 twig('331916',.18,.16,[-.87,-4.64,k*1.81],[-.64,-5.32,k*1.85],[.64,-5.32,k*1.85],[.87,-4.64,k*1.81],5);
 pop()
}
function deerEar(k,id,t,coat){
 const twitch=exp(-(((t*.5+.186*id+.35*k)%2-1)**2)*140)*.15;
 push(-4,5.8,k*5.9,-.51+.07*sin(t*2+id+k)+twitch,.71*k,-.3*k);
 form(earBase,coat);
 ball('422f29f',-7.9,.54,k*1.35,5.78,2.4,.74,-.08);
 ball('987569f',-7,.68,k*1.78,4.36,1.66,.35,-.12);
 twig('d5b994f',.33,.05,[-2,-1.2,k*1.1],[-6,-2.61,k*2],[-12,-1,k*1.3],[-14,.27,.54*k]);
 pop()
}
function deerEye(k,id,t){
 const blink=1;
 ball('aa947bf',5.49,3.98,k*6.54,4.3,3.6,1.59,.18);
 push(6.11,4.06,k*7.5,.1,.17*k);
 ball('443026f',0,0,0,3.12,1.96*blink+.22,1.2);
 ball('201713e',.05,0,k*.46,2.42,1.59*blink,1.3);
 ball('5f3d23e',.25,0,k*.87,1.63,1.42*blink,1);
 ball('110f10e',.42,.09,k*1.5,1.24,.82*blink,.56);
 ball('f2f9ffl',.84,.56*blink,k*1.94,.267*blink);
 ball('cdd2dcl',-.46,.69*blink,k*1.81,.111*blink);
 twig('29211fk',.34,.1,[2.93,0,k*.46],[2.1,2.33*blink,k*1.64],[-.83,2.01*blink,k*1.84],[-3.72,.1,k*.1],9);
 twig('32201ak',.17,.23,[2.84,-.03,k*.39],[1.3,-1.97*blink,k*1.6],[-1.28,-1.8*blink,k*1.45],[-2.81,-.15,k*.45],8);
 twig('cead86f',.59,.13,[2.9,1.65,k*.19],[-.28,3.22,k*.78],[-2.68,2.74,k*.4],[-4.8,1.9,-.08*k],7);
 pop()
}
function stag(p,id,t,kick){
 const coat=['765847f','584037f','7e634df','5d4939f','806351f','624e43f'][id];
 form(reindeerBody,coat);
 ball('b39c87f',6.6,-11.03,0,17.4,4.32,8.9,-.04);
 ball('c9b49bf',-36.5,7.86,0,4.39,7.2,8.4,-.23);
 push(-37,12,0,-.39+.135*sin(p));
 ball('d9cdb9f',-4.8,0,0,7.18,3.26,3.64);
 for(let i=0;i<8;i++){
  const r=seed(i);twig(i%2?'c2ae97f':'ded5c7f',1.53,.1,[-5,1,0],[-8,r*3.5-2,3*sin(i)],[-11,1.5*r,2*cos(i)],[-12-2*r,-1.5*r,2.2*sin(i)],4)
 }
 pop();
 winterHair(deerBarrel,139);
 for(const k of sides){
  limb(k,false,p+.46*k,coat,id);limb(k,true,p-2.67+.55*k,coat,id)
 }
 form(bellyBand,'412821k');
 bandSeams(girth,1.66,0,26);
 for(const k of sides)harness(k);
 // The ruff is part of the neck silhouette. Longer pale fibers emerge at
 // its lower throat and sweep towards the sternum as the neck moves.
 const response=gaussian(strokeAge-.51-.24*(1+Math.floor(id/2))-.057*(id%2),.135);
 push(19.2,5,0,-.17+.083*sin(p-.8)+.065*kick+.079*response);
 drawWinterNeck();
 winterHair(deerRuff,147);
 // The pale underfur is in the neck mesh itself. Small guard hairs
 // follow its contour rather than hanging as separate spikes.
 form(yokeBand,collarHide);
 bandSeams(yoke,1.93,1,32);
 for(const k of sides){
  for(let i=0;i<7;i++){
   const angle=k*(.23+i*.397),v=yoke(angle,.62);
   ball(i%2?bellLip:bellCopper,...v,i%2?.54:.73);
   if(i===2||i===4){
    const c=yoke(angle,1.1);jingler(c[0],c[1]-1,c[2],k,.26*sin(p+k+i*.34),i===2?.94:.72)
   }
  }
  const [x,y,z]=yoke(k*1.65,.83);
  for(const s of sides){
   rod(bellLip,[x-1.8,y+s*2.04+1,z],[x+1.8,y+s*2.04-1,z],.27);
   rod(bellCopper,[x+1.8*s,y-2.04-s,z],[x+1.8*s,y+2.04-s,z],.29)
  }
 }
 jingler(25,4.93,0,1,.2*sin(p-.28),1.02);
 // Head transform and the bit coordinates are the same as the prior rig.
 push(20,28,0,-.082+.106*sin(p-1.4),.072*sin(t*2+id));
 form(stagHead,coat);form(underJaw,'b7a08af');
 winterHair(deerFace,57);
 form(muzzlePad,'352e2bf');form(noseBand,'45281fk');bandSeams(noseband,.79,0,17);
 const bits=[];
 for(const k of sides){
  deerEar(k,id,t,coat);
  ball('4c3b35f',25.07,1.46,4.41*k,2.8,1.73,.91,.29,.12*k);
  ball('171617e',25.47,1.29,4.92*k,2.04,.94,.71,.37,.09*k);
  twig('805e4df',.31,.1,[24,.91,5.25*k],[25,2.6,k*5.53],[26.9,2.65,k*4.82],[27.65,2.1,k*3.52],7);
  twig('271c1ak',.21,.17,[26.9,-2.95,k*3.68],[24.6,-3.22,k*5.55],[17.95,-3.87,k*5.14],[12,-3.72,k*4.76],9);
  deerEye(k,id,t);rack(k,id);
  curve('472921k',.86,[-5,8,k*5],[-5,5,k*8.44],[-3,1.4,k*8.9],[-1,-1.2,k*8.76],9);
  curve('583625k',.88,[-1,-1.2,k*8.76],[4,-1.83,k*8.24],[11,-3.1,k*6.1],[16,-3.5,k*5.74],10);
  twig('a8754ak',.15,.15,[-1,-.97,k*9.56],[4,-1.6,k*9.04],[11,-2.87,k*6.9],[16,-3.27,k*6.54],9);
  ball(bellCopper,-1,-1.2,k*8.81,1.18);ball(bellLip,-1,-1.2,k*9.82,.53);
  ball(gold,16,-3.5,k*5.6,1.83);ball('33211dk',16,-3.5,k*6.45,1.24);
  bits.push(at(16,-3.5,k*6.3))
 }
 pop();pop();return bits
}

const audio=window.teamAudio;
const halo=document.createElement('canvas');cv.before(halo);halo.id='halo';const h=halo.getContext('2d');
let last=performance.now(),time=0,age=0,paused=false,rest=0,frameId,
 wd=0,ht=0,dpr=1,F=1;
function size(){
 wd=innerWidth;ht=innerHeight;dpr=min(devicePixelRatio,2);
 cv.width=halo.width=wd*dpr;cv.height=halo.height=ht*dpr;
 gl.viewport(0,0,cv.width,cv.height);h.setTransform(dpr,0,0,dpr,0,0);
 F=max(wd,ht)*1.32;gl.uniform3f(uFrame,wd,ht,F)
}
function lightSpot(x,y,r,intensity,color){
 let g=h.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+color+','+intensity+')');
 g.addColorStop(.24,'rgba('+color+','+intensity*.36+')');g.addColorStop(1,'rgba('+color+',0)');
 h.fillStyle=g;h.fillRect(x-r,y-r,2*r,2*r)
}
function wake(){
 if(frameId||document.hidden)return;
 if(typeof stamp==='undefined'&&document.readyState!=='complete'){
  document.addEventListener('DOMContentLoaded',()=>{frameId=0;wakeAfterPlate()},{once:true});
  frameId=-1
 }else wakeAfterPlate()
}
function wakeAfterPlate(){if(!document.hidden)frameId=requestAnimationFrame(frame)}
function restart(){
 resetDriver();orbitComplete=false;orbitSerial++;leadInView=pendingLift=false;impulses.length=0;clearTimeout(rest);time=0;rest=0;last=performance.now();paused=reduced.matches;
 audioButton.hidden=paused||!audio||audioButton.disabled;
 if(paused)audio?.stop();else audio?.restart();
 wake()
}
// Propagate each impulse from the lead animals to the runners. Overlapping
// impulses share the available clearance without resetting the previous pose.
const impulses=[];
let leadInView=false,pendingLift=false;
function recoil(delay){
 let free=1,settle=0;
 for(const start of impulses){
  const u=time-start-delay;
  if(u<0||u>1.92)continue;
  const spring=smooth(u/.39)*(1-smooth((u-.39)/.98));
  free*=1-spring;
  settle=max(settle,.085*sin(PI*sat((u-1.22)/.68))**2)
 }
 return 1-free-free*settle
}
function frame(now){
 frameId=0;const dt=min(.08,max(0,(now-last)/1000));last=now;
 const duration=25.2;
 if(!paused){age+=dt;time+=dt}
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);h.clearRect(0,0,wd,ht);
 if(orbitComplete){
  audio?.stop();
  if(!reduced.matches){rest=setTimeout(restart,(48+44*Math.random())*1000)}
  return
 }
 orbitFrame(paused?duration*.48:guideTime(time),age);
 if(!paused)wake()
}
// A physical ring on the glass. Distances are in the same model units
// as the runners, not in projected pixels. +Z points towards the viewer.
let orbitComplete=false,orbitDuration=25.2,orbitSerial=0;
const glassLoc=uni('orbitGlass');
let soleContact=null;
const orbitFrame=(()=>{
 const R=358,lat=.716*R,ring=sqrt(R*R-lat*lat),tilt=.113,home=-PI*.5;
 const lap=ring*tau,span=482,travel=lap+span,entry=6.1,speed=travel/(25.2-2*entry);
 const add=(a,b,f=1)=>a.map((n,i)=>n+b[i]*f),times=(a,s)=>a.map(n=>n*s),
       unit=a=>times(a,1/(hypot(...a)||1)),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
       cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
       mix=(a,b,u)=>add(times(a,1-u),b,u),up=[0,1,0];
 function onRing(s){
  // From the rear midpoint, go left behind the globe, right across its face.
  const a=home-s/ring,q=ring*sin(a);
  return [ring*cos(a),lat*cos(tilt)-q*sin(tilt),lat*sin(tilt)+q*cos(tilt)]
 }
 // Inbound and outbound cubics have the same endpoints and tangents as
 // the track. Invert arc length once so curved sections don't stretch the team.
 const start=onRing(0),T=unit(add(onRing(.1),onRing(-.1),-1));
 // Preserve the ring tangent and ease the depth of the free flight.
 // Keep the departure broadside longer so the sleigh does not hide the team.
 const entryDepth=2.82,exitDepth=2.38;
 function approach(out,extent){
  const B=add(start,T,(out?.94:-.74)*R),C=times(out?[-min(1.85,extent*.65),.879,-1.16]:[min(1.67,extent*.65),1.19,-1.49],R),
        D=times(out?[-extent,.518,-exitDepth]:[extent,.72,-entryDepth],R);
  const pts=[start],dist=[0];
  for(let i=1;i<=360;i++){
   const u=i/360,v=1-u,p=start.map((x,j)=>v*v*v*x+3*v*v*u*B[j]+3*v*u*u*C[j]+u*u*u*D[j]);
   pts.push(p);dist.push(dist[i-1]+hypot(...add(p,pts[i-1],-1)))
  }
  return {length:dist[360],sample(d){
   let a=0,b=360;
   while(b-a>1){let m=(a+b)>>1;if(dist[m]<d)a=m;else b=m}
   return mix(pts[a],pts[b],(d-dist[a])/(dist[b]-dist[a]))
  }}
 }
 // Use the neutral carriage centre as a single reference. Follow the
 // same bank, radius and perspective as mount(), excluding the tiny vertical
 // bob, the shake and the voluntary leap. All stations still share one lead.
 let inbound,outbound,serial=-1,previous=0,cursor=0,baseCount,grid,seconds,points,key='';
 const path=d=>d<0?inbound.sample(-d):d>lap?departure(d-lap):onRing(d);
 function departure(d){
  if(d<=outbound.length)return outbound.sample(d);
  // A window can grow during the pass. Continue the same tangent and
  // straighten it off screen rather than relocating the active path.
  const e=outbound.sample(outbound.length),u=d-outbound.length;
  const tangent=add(e,outbound.sample(outbound.length-1),-1);
  const a=R*(1-exp(-u/R));
  return add(add(e,tangent,a),[-1,0,0],u-a)
 }
 function anchor(d){
  const p=path(d),X=unit(add(path(d+9),path(d-9),-1));
  const f=smooth(max(-d,d-lap)/195),n=unit(p);
  const Y=cross(unit(cross(X,unit(mix(unit(mix(n,up,f)),up,.04)))),X);
  return add(mix(times(n,R),p,f),Y,51.2)
 }
 function locateIn(values,x){
  let lo=0,hi=values.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(values[mid]<x)lo=mid;else hi=mid}
  return lo+sat((x-values[lo])/(values[hi]-values[lo]))
 }
 function read(values,i){
  const k=min(values.length-2,Math.floor(i));
  return values[k]+(values[k+1]-values[k])*(i-k)
 }
 function setTrack(){
  const basis=max(1,orb.offsetWidth*.3975);
  const extent=z=>max(2.48,.5*wd*(hypot(1/basis,1/F)+z/F)+.63);
  inbound=approach(false,extent(entryDepth));outbound=approach(true,extent(exitDepth));
  // Uniform stations in model space. Ease the resolution outside the ring.
  grid=[];points=[];
  const samples=(from,to,n)=>{
   for(let i=0;i<n;i++)grid.push(from+(to-from)*i/n)
  };
  samples(-inbound.length-span,0,360);
  samples(0,lap,480);
  samples(lap,lap+outbound.length,360);
  grid.push(lap+outbound.length);
  baseCount=grid.length;
  for(const d of grid)points.push(anchor(d));
  key='';cursor=previous=0;serial=orbitSerial
 }
 function projectTrack(k){
  // k = scale/focal length. Work in projected pixels divided by scale.
  // Match exactly the old speed at the front centre, not the mean of a lap.
  const px=p=>p[0]/(1-k*p[2]),py=p=>p[1]/(1-k*p[2]);
  const ref=speed*(px(anchor(lap*.5+.5))-px(anchor(lap*.5-.5)));
  const last=lap+outbound.length;
  // Only extend the exit for a window which grew after the entry began.
  // The extension progressively straightens to fixed depth.
  const margin=.5*wd*R*hypot(1/max(1,orb.offsetWidth*.3975),1/F);
  // Bound with the unzoomed scale. Tolerate fractional CSS pixel rounding.
  const safe=margin+wd*.5*exitDepth*R/F+.57*R;
  const far=departure(outbound.length);
  let extra=max(0,safe+far[0]);
  if(extra>0){
   const tangent=add(far,outbound.sample(outbound.length-1),-1);
   extra+=(1+tangent[0]+abs(tangent[2])*wd*.5/F)*R
  }
  grid.length=points.length=baseCount;
  const nb=extra>0?60:0;
  for(let i=1;i<=nb;i++){
   const d=last+extra*i/nb;grid.push(d);points.push(anchor(d))
  }
  seconds=new Float64Array(grid.length);
  // The driver can be nearly stationary in projection while a pair
  // is already broadside. Limit the fastest station, not just the sled.
  const projected=new Float64Array(grid.length);
  // Match the straight fly-by's 1.391 viewport traverse over 21.6 s
  // with 3.45 s of easing. The sleigh trails its growing formation.
  // Limit model lengths per second as well as pixels on wide displays.
  const sc=k*F,portrait=wd<ht*.86;
  const flyBy=(portrait?1.57:1.391)*wd/(21.6-3.45);
  const carriage=min(.91*flyBy/sc,.78*ref);
  const wide=smooth((wd/ht-1.6)/1.08);
  for(const offset of [0,span-292,span-146,span]){
   let x,y;
   for(let i=0;i<grid.length;i++){
    const p=offset?anchor(grid[i]+offset):points[i],a=px(p),b=py(p);
    if(i){
     const ds=grid[i]-grid[i-1];
     const onGlass=smooth((grid[i]+offset+135)/168)*(1-smooth((grid[i]+offset-lap+32)/170));
     const weight=offset?.73+.27*onGlass:1;
     const slope=hypot(a-x,b-y)/ds;
     projected[i]=max(projected[i],slope*weight);
     if(grid[i]<0&&(offset===0||offset===span)){
      // Ease in the first pair from outside the edge. The distance-based
      // ramp survives resize and recalls without a second launch clock.
      const entered=.5-a*sc/wd;
      const ramp=smooth((entered+.018)/.164);
      const perspective=sqrt(1/(.735*(1-k*p[2])));
      const limit=offset?carriage*(.61+.47*wide+(.63-.39*wide)*ramp)
                        :carriage*perspective;
      // Relinquish control progressively as the team settles on the ring.
      const blend=smooth(-grid[i]/span);
      const guided=slope*ref/limit;
      projected[i]+=blend*max(0,guided-projected[i])
     }
    }
    x=a;y=b
   }
  }
  // Soften the transition as the limiting pair changes. Keep the centre
  // broadside pass at its reference speed and avoid spikes at contact.
  for(let i=1;i<points.length;i++){
   const step=grid[i]-grid[i-1];
   let avg=0,weight=0;
   for(let j=max(1,i-18);j<=min(points.length-1,i+18);j++){
    const w=gaussian(grid[j]-grid[i],31);avg+=w*projected[j];weight+=w
   }
   const ringSpan=smooth((grid[i]+span+135)/236)*(1-smooth((grid[i]-lap+100)/236));
   const slope=max(.96*ringSpan,projected[i]*.983,avg/weight);
   seconds[i]=seconds[i-1]+slope*step/ref
  }
 }
 function advance(sec,sc){
  if(serial!==orbitSerial||!grid||sec<previous)setTrack();
  const k=sc/F,projection=wd+':'+ht+':'+orb.offsetWidth+':'+Math.round(k*1e7);
  if(projection!==key){
   // Time since launch is not a fraction of a changing duration. Keep the
   // same physical station and only re-time the distance still ahead.
   const at=key?read(grid,cursor):grid[0];
   projectTrack(k);cursor=locateIn(grid,at);key=projection
  }
  const end=seconds[seconds.length-1];
  if(paused){
   orbitComplete=false;orbitDuration=end;
   return (25.2*.48-entry)*speed
  }
  const elapsed=read(seconds,cursor)+max(0,sec-previous);previous=sec;
  cursor=locateIn(seconds,elapsed);
  orbitDuration=sec+max(0,end-elapsed);
  orbitComplete=elapsed>=end;
  return read(grid,cursor)+span
 }
 return function orbitFrame(sec,age){
  const rect=orb.getBoundingClientRect(),stagePose=new DOMMatrixReadOnly(getComputedStyle($('stage')).transform==='none'?undefined:getComputedStyle($('stage')).transform);
  const diameter=rect.width/(abs(stagePose.a)+abs(stagePose.b));
  const rx=rect.left+rect.width*.5-wd*.5+.043*diameter*stagePose.b;
  const ry=ht*.5-rect.top-rect.height*.5+.043*diameter*stagePose.a;
  const edge=diameter*.3975,radius=edge/sqrt(1+(edge/F)**2),sc=radius/R,center=[rx,ry,0];
  const lead=advance(sec,sc),opacity=1;
  const world=p=>add(center,p,sc);
  function project(p){
   const f=F/(F-p[2]);
   return [wd*.5+rx+(p[0]-rx)*f,ht*.5-ry-(p[1]-ry)*f]
  }
  if(!leadInView&&project(world(path(lead-13)))[0]<wd-min(85,sc*93)){
   leadInView=true;
   if(pendingLift){impulses.push(time);pendingLift=false}
  }
  const visible=p=>{
   const d=[p[0]-rx,p[1]-ry,p[2]-F],u=sat(-F*d[2]/dot(d,d));
   return hypot(d[0]*u,d[1]*u,F+d[2]*u)>=radius-.4
  };
  function spot(p,w,a,color){
   if(!visible(p))return;
   const [x,y]=project(p);
   lightSpot(x,y,w*sc*F/(F-p[2]),a,color)
  }
  function mark(P,T,w,strength){
   if(P[2]<radius**2/F)return;
   const [x,y]=project(P),[a,b]=project(add(P,T,sc*6));
   h.save();h.translate(x,y);h.rotate(Math.atan2(b-y,a-x));
   h.scale(sc*F/(F-P[2]),sc*F/(F-P[2]));
   h.fillStyle='rgba(20,25,40,'+.54*strength+')';
   h.beginPath();h.ellipse(0,0,w,1.95,0,0,tau);h.fill();
   h.fillStyle='rgba(254,231,184,'+.77*strength+')';
   h.beginPath();h.ellipse(0,1.3,w*.73,.57,0,0,tau);h.fill();h.restore()
  }
  h.globalAlpha=opacity;
  // Each pair shares a station. Lateral separation is across the glass,
  // not in camera space. The carriage and both rails bank into the curve.
  const stations=[];
  function mount(d,lane,id,phase=0){
   const sled=id<0,localScale=sled?1:1-.021*(id%3);
   const p=path(d),X=unit(add(path(d+9),path(d-9),-1));
   const airborne=smooth(max(-d,d-lap)/195);
   const N=unit(mix(unit(p),up,airborne)),W=unit(cross(X,N));
   const railShift=add(p,W,lane);
   const radial=unit(railShift);
   const sole=mix(times(radial,R),railShift,airborne);
   const outward=unit(mix(radial,up,airborne));
   const Z=unit(cross(X,unit(mix(outward,up,sled?.04:.41)))),Y=cross(Z,X);
   const pulse=recoil(sled?.39:(2-Math.floor(id/2))*.124);
   const jump=(sled?35:62)*max(0,pulse);
   const bounce=sled?airborne*2.7*sin(age*3.1):1.6*sin(phase-.4)+.94*sin(2*phase-.2);
   const base=add(sole,Y,localScale*((sled?51.2:48.6)+bounce)+jump);
   const pos=world(base),s=sc*localScale;
   const wave=(sled?.112:.138)*pulse;
   stations.push(pos);
   M=[X[0]*s,Y[0]*s,Z[0]*s,pos[0], X[1]*s,Y[1]*s,Z[1]*s,pos[1], X[2]*s,Y[2]*s,Z[2]*s,pos[2]];
   if(wave)M=mult(M,pose(0,0,0,wave));
   if(sled){
    if(airborne<1)for(const k of sides){
     const P=at(0,-51,k*32);
     // A fixed-width 2D contact streak flips at the horizon. Project the
     // footprint along the rail and fade before the tangent degenerates.
     const face=(P[2]-radius*radius/F)/radius;
     if(face<=.035)continue;
     const [a,b]=project(add(P,X,-25*sc)),[c,d]=project(add(P,X,25*sc));
     const half=.5*hypot(c-a,d-b)*(F-P[2])/(sc*F);
     mark(P,X,min(25,half),smooth((face-.035)/.26)*(1-airborne)*sat(1-jump/6))
    }
    return
   }
   // The foot is planted only on its power stroke. Intersect the actual
   // leg ray with the surface before the knee / hock solver runs.
   soleContact=(hoof,q)=>{
    const u=(q/tau%1+1)%1;
    const planted=smooth((u>.8?u-1+.11:u+.11)/.14)*(1-smooth((u-.279)/.134));
    const weight=planted*(1-airborne);
    if(!weight)return;
    const seed=add(add(base,X,hoof[0]*localScale),Z,hoof[2]*localScale);
    const y=dot(seed,Y),disc=R*R-dot(seed,seed)+y*y;
    if(disc<=0)return;
    const ground=(sqrt(disc)-y)/localScale;
    const target=ground+4.25+jump/localScale;
    hoof[1]+=weight*(target-hoof[1]);
    if(jump<4)mark(at(hoof[0],ground+.42,hoof[2]),X,4.7,weight*(1-jump/4))
   }
  }
  // Four spatial cues: approach to the front, far bend, lift-off and departure.
  const fraction=(lead-span)/lap;
  drive(time,Number(fraction>.196)+Number(fraction>.58)+Number(fraction>.929)+Number(fraction>1.31));
  mount(lead-span,0,-1);
  // Express the next pair's position in the driver's local coordinate frame.
  const target=world(path(lead-span+188)),toward=add(target,at(0,83,0),-1);
  const local=j=>M[j]*toward[0]+M[j+4]*toward[1]+M[j+8]*toward[2];
  glance=Math.tanh(2.8*local(2)/max(1,local(0)))+.072*sin(age*1.55);
  lookDown=Math.tanh(local(1)/max(1,local(0)))*.66;
  reinSound(project(stations[0])[0]/wd*2-1,visible(stations[0])?.93:.61);
  const couplings=[at(79,2,-33),at(79,2,33)];
  const guides=[reinGuide(0),reinGuide(1)];
  const {hands,lamp,starboard,rearLamp}=coach(age,recoil(.39));
  let previous=hands,trace=couplings;
  for(let pair=0;pair<3;pair++){
   const bits=[],hitch=[];
   for(let j=0;j<2;j++){
    const sign=j?1:-1,id=2*pair+j,d=lead-(2-pair)*146-sign*13;
    const p=sec*(speed*tau/141+.084*sin(id*4.12))+[0,2.45,1.33,4.76,3.8,1.72][id];
    mount(d,sign*(29+pair*1.5),id,p);
    bits.push(stag(p,id,age,recoil((2-pair)*.124))[j]);hitch.push(at(-8,4,sign*12));
    soleContact=null
   }
   M=I;
   for(let j=0;j<2;j++){
    function connect(A,B,sag,r,color){
     const n=unit(add(mix(A,B,.5),center,-1)),distance=hypot(...add(A,B,-1))/sc;
     const point=f=>add(add(mix(A,B,f),n,sc*min(21,distance**2/(6*R))),up,-sc*sag);
     curve(color,r*sc,A,point(.31),point(.69),B,12)
    }
    drawRein(previous[j],bits[j],sc,j,pair,strokeAge,guides[j]);
    connect(trace[j],hitch[j],6+sin(4*age+j),1.23,'70412dk')
   }
   previous=bits;trace=hitch
  }
  const mid=mix(stations[0],mix(stations[5],stations[6],.5),.5);
  // The painted rim is inset by about one CSS pixel at desktop size.
  // Offset only the optical sphere, in the rotating stage's coordinates.
  const opticalEdge=diameter*.39696;
  const opticalRadius=opticalEdge/hypot(1,opticalEdge/F);
  gl.uniform4f(glassLoc,rx-.0006*diameter*stagePose.b,ry-.0006*diameter*stagePose.a,opticalRadius,mid[2]);gl.uniform1f(uAlpha,opacity);gl.uniform3fv(uLamp,lamp);gl.uniform3fv(uRearLamp,rearLamp||lamp);
  const horizon=radius*radius/F;
  refreshPlate(stagePose,diameter);
  wash(rearLamp,stagePose,diameter,rx,ry,age);
  const opticalCentre=[rx-.0006*diameter*stagePose.b,ry-.0006*diameter*stagePose.a];
  renderLit(mid[0],mid[1],sc,stations.some(p=>p[2]>horizon-85*sc),
    [[lamp,starboard,rearLamp],opticalCentre,opticalRadius,opticalEdge,stagePose,diameter,age]);
  const foot=world(times(unit(add(lamp,center,-1)),R+.7));
  spot(foot,47,.27*sat(1-abs(hypot(...add(lamp,center,-1))-radius)/(145*sc)),'255,193,101');
  // Fine glints follow the runner track, fading in place as the sled passes.
  for(let j=0;j<28;j++){
   const d=lead-span-j*6.6;
   if(d<0||d>lap)continue;
   const p=onRing(d),z=unit(cross(add(onRing(d+.2),onRing(d-.2),-1),p));
   for(const k of sides){
    const q=world(times(unit(add(p,z,k*32)),R+1.1));
    if(q[2]<radius**2/F)continue;
    const [x,y]=project(q);h.fillStyle='rgba(246,227,174,'+(.35*(1-j/28))+')';
    h.beginPath();h.arc(x,y,max(.39,sc*(1-j/28)),0,tau);h.fill()
   }
  }
  const stereo=project(lamp)[0]/wd*2-1;
  if(!paused)audio?.music(stereo*1.3,smooth(sec/1.35)*smooth((orbitDuration-sec)/1.2)*(visible(lamp)?.8:.29),lead-span>lap*.32,time,sec,strokeAge)
 }
})();

$('stage').addEventListener('globeshake',()=>{
 if(reduced.matches)return;
 if(rest)restart();
 if(!leadInView){pendingLift=true;return}
 while(impulses.length&&time-impulses[0]>2.5)impulses.shift();
 if(!impulses.length||time-impulses[impulses.length-1]>.19)impulses.push(time);
 wake()
});
document.addEventListener('visibilitychange',()=>{

 if(!document.hidden){last=performance.now();if(!rest)wake()}
});
addEventListener('resize',()=>{size();if(!rest)wake()});
reduced.addEventListener('change',restart);size();restart()
})();
