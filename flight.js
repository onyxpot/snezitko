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
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec4 a;
layout(location=3) in vec4 b;
layout(location=4) in vec4 c;
layout(location=5) in vec4 tint;
layout(location=6) in vec2 taper;
uniform vec3 frame;
uniform vec3 origin;
uniform bool depthOnly;
out vec3 N,P,Q,shadowPos;
flat out vec4 paint;
void main(){
 vec3 q=p;
 float d=mix(taper.x,taper.y,p.y*.5+.5);
 q.xz*=d;
 vec4 v=vec4(q,1.);
 P=vec3(dot(a,v),dot(b,v),dot(c,v));
 mat3 m=transpose(mat3(a.xyz,b.xyz,c.xyz));
 vec3 nn=n;
 nn.y+=(taper.x-taper.y)*.5*dot(p.xz,n.xz);
 N=normalize(m*(nn/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
 paint=tint;
 Q=q*vec3(length(m[0]),length(m[1]),length(m[2]))/origin.z;
 vec3 L=normalize(vec3(-.46,1.,.58)),X=normalize(cross(vec3(0.,1.,0.),L)),Y=cross(L,X);
 vec3 r=(P-vec3(origin.xy,0.))/origin.z;
 shadowPos=vec3(dot(X,r),dot(Y,r),-dot(L,r))/vec3(420.,405.,550.);
 float w=frame.z-P.z;
 gl_Position=depthOnly?vec4(shadowPos,1.):vec4(2.*P.xy*frame.z/frame.xy,-P.z,w);
}`);
shader(gl.FRAGMENT_SHADER,`
in vec3 N,P,Q,shadowPos;
flat in vec4 paint;
uniform vec3 lamp,origin;
uniform bool depthOnly;
uniform highp sampler2DShadow shadowMap;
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
void main(){
 if(depthOnly){frag=vec4(1.);return;}
 vec3 n=normalize(N),l=normalize(vec3(-.46,1.,.58)),v=vec3(0.,0.,1.);
 vec3 albedo=pow(paint.rgb,vec3(2.2));
 float metal=float(paint.a==1.),fur=float(paint.a==3.),cloth=float(paint.a==4.),wood=float(paint.a==5.);
 float grain=noise(Q*vec3(4.,4.,4.));
 float fiber=noise(Q*vec3(4.5,.47,4.5)+vec3(sin(Q.y*.53+Q.x*.13),0.,0.));
 float weave=sin(Q.y*6.)*cos(Q.x*7.)*.04;
 albedo*=1.+fur*(.59*(fiber-.5)+.37*(grain-.5))+cloth*(weave+.35*(grain-.5))+wood*(noise(Q*vec3(.15,3.,.21))-.5)*.54;
 n=normalize(n+vec3(fiber-.5,grain-.5,.2-grain*.4)*(.32*fur+.14*cloth+.023));
 float facing=max(0.,dot(n,l));
 vec3 st=shadowPos*.5+.5;
 st.z-=.00058+.00165*(1.-facing);
 float vis=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  vis+=texture(shadowMap,st+vec3(float(i)*.00057,float(j)*.00057,0.))/9.;
 }
 if(max(abs(shadowPos.x),abs(shadowPos.y))>.996)vis=1.;
 float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
 vec3 ll=(lamp-P)/origin.z;
 float lampGlow=1./(1.+dot(ll,ll)/550.);
 vec3 light=mix(vec3(.115,.108,.13),vec3(.39,.46,.60),n.y*.5+.5)
  +vec3(.97,.998,1.055)*vis*facing
  +vec3(.48,.56,.77)*max(0.,dot(n,normalize(vec3(.5,.46,-.75))))
  +vec3(2.1,1.,.27)*lampGlow*(.29+max(0.,dot(n,normalize(ll))));
 float h=max(0.,dot(n,normalize(l+v)));
 vec3 color=albedo*light*(.74+.26*vis);
 color+=vec3(.92,.97,1.)*mix(.019,.4,metal)*pow(h,26.+49.*metal)*vis;
 vec3 R=reflect(-v,n);
 float strip=smoothstep(.55,.75,R.y)+.4*exp(-abs(R.y+.41)*16.);
 color+=metal*albedo*(strip*.86+.27*pow(1.-abs(R.x),6.));
 color+=edge*mix(vec3(.18,.22,.33),vec3(.75,.49,.21),metal)*(.52+.48*n.y)*(.7+1.52*fur);
 color+=edge*lampGlow*vec3(.84,.34,.08);
 if(paint.a==2.)color=paint.rgb*1.7;
 color=color/(1.+color*.32);
 frag=vec4(pow(clamp(color,0.,1.),vec3(.45455))*alpha,alpha);
}`);
gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
const uni=k=>gl.getUniformLocation(program,k),uFrame=uni('frame'),uLamp=uni('lamp'),uAlpha=uni('alpha'),uOrigin=uni('origin'),uDepth=uni('depthOnly');
const map=gl.createTexture(),fb=gl.createFramebuffer(),resolution=innerWidth<740?1024:2048;
gl.bindTexture(gl.TEXTURE_2D,map);
gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,resolution,resolution);
for(const [field,value] of [[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,field,value);
gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,map,0);
gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
function renderLit(x,y,sc){
 gl.uniform3f(uOrigin,x,y,sc);
 gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,resolution,resolution);
 gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniform1i(uDepth,1);
 for(const b of batches)if(b.k)b.draw(true);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height);gl.bindTexture(gl.TEXTURE_2D,map);gl.uniform1i(uDepth,0);
 for(const b of batches)if(b.k)b.draw(false)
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
 const data=new Float32Array((indices.length<=1296?8500:64)*18),buf=buffer(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
 for(let i=0;i<5;i++)attr(i+2,i===4?2:4,18,4*i,1);
 const obj={data,k:0,draw(upload){
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  if(upload)gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,this.k);
  gl.drawElementsInstanced(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0,this.k/18);if(!upload)this.k=0
 }};batches.push(obj);return obj
}
function round(u,v){const r=sin(v*PI),p=[r*cos(u*tau),-cos(v*PI),r*sin(u*tau)];return [...p,...p]}
const sphere=mesh(18,12,round),bead=mesh(10,7,round),tube=mesh(10,1,(u,v)=>[cos(tau*u),2*v-1,sin(tau*u),cos(tau*u),0,sin(tau*u)]);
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
 const a=type.data;let k=type.k;
 a.set(m,k);k+=12;
 let rgba=shades.get(color);
 if(!rgba){let n=parseInt(color.slice(0,6),16);rgba=[(n>>16)/255,(n>>8&255)/255,(n&255)/255,color[6]==='m'?1:color[6]==='l'?2:color[6]==='f'?3:color[6]==='c'?4:color[6]==='w'?5:0];shades.set(color,rgba)}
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


const gold='c18b49m',bright='ebc985m',ivory='dfdfdaf',red='972330c',wine='651729c',boot='291b25',leather='49242a',light='ffe0a2l',sides=[-1,1];
function parcel(x,y,z,w,h,d,color,angle){
 push(x,y,z,angle,.14);
 box(color,0,0,0,w,h,d);box(color,0,h-2,0,w+1,2.4,d+1);
 box(gold,0,0,0,2.1,h+.7,d+1.4);box(gold,0,0,0,w+1.35,h+.85,2);
 for(const k of sides)curve(bright,.98,[0,h,0],[k*13,h+3,-2],[k*8,h+13,3],[0,h,0],8);
 pop()
}
// Torso, turned head, gathered sleeves and trailing hat, lofted across measured sections.
const parka=loft([[-11,1,0,9,10],[-5,2,0,32,28],[3,3,0,34,29],[12,4,0,32,28],[15,5,0,30,27],[21,4,0,31,27],[31,3,0,30,25],[44,1,0,25,24],[53,-2,0,21,24],[59,-1,0,13,16],[62,0,0,4,6]],true,15,.026,64);
const skull=loft([[-14,6,0,.4,.4],[-12,6,0,9,10],[-8,4,0,13,13],[-4,3,0,14.4,14],[1,1.3,0,15.8,15.3],[5,0,0,16,15.7],[9,0,0,16.3,15.3],[14,-1,0,16.7,15.7],[21,-2,0,14,13.8],[26,-4,0,8,7],[28,-4,0,.5,.5]],true);
const noseMesh=loft([[-1,17,0,.2,.4],[.4,18,0,3.8,3.8],[2.5,18.3,0,4.5,3.45],[5,17.4,0,3.5,2.4],[10,15,0,2.2,1.9],[14,14,0,.4,1]],true);
const velvetHat=loft([[-43,11,0,.1,.1],[-39,20,0,4,4],[-33,28,0,6,7],[-26,32,0,8.5,10],[-17,32,0,11.7,14],[-10,29,0,12.6,17],[-2,27,0,12,18],[7,24,0,9,15],[14,19,0,5,10],[17,17,0,1,1]],false,9,.044,44);
const brim=loft([[12,-1,0,16,16],[14,-1,0,19,18.5],[18,-1,0,20,19],[22,-2,0,19,18.5],[24,-3,0,15,14]],true,23,.019,64);
const mane=loft([[-43,30,0,.4,.3],[-38,27,0,5,6],[-29,19,0,12,14],[-22,14,0,15,17],[-13,7,0,18,19],[-6,5,0,14,17],[-3,5,0,9,14]],true,15,.058,52);
const sleeveMesh=loft([[-1,0,0,5,5],[2,0,0,10.4,10.4],[6,0,0,11.35,11.6],[12,0,0,10.7,10.8],[16,0,0,11.3,10],[23,0,0,9.3,10],[29,0,0,9.5,9.5],[33,0,0,8.5,8.5]],false,11,.026,38);
const whites=['c4c0b9f','e3e1daf','fff9ebf','d4d7d9f','abafb3f','e6e9edf'];
function furRing(x,y,z,rx,rz,length,n=60){
 const count=Math.round(n*.84);
 for(let i=0;i<count;i++){
  const a=i*tau/count,co=cos(a),si=sin(a),h=length*(.48+.56*seed(i+4)),r=.2+seed(3*i+43)*1.25;
  const u=x+rx*co,w=z+rz*si,v=y+.87*sin(7*a),tilt=(seed(3*i)-.48)*3;
  const color=whites[i%5];
  ball(color,u+r*.5*co,v-h*.28,w+r*.5*si,1.67,h*.48,1.63,.26*tilt);
  twig(color,1.02,.08,[u,v,w],[u+co*r,v-.52*h,w+si*r],[u+co*(r+1.6)+tilt,v-h*.9,w+si*(r+1.4)],[u+co*r+tilt,v-h,w+si*r+tilt],3)
 }
}
function locks(A,B,C,D,width,count,offset){
 for(let j=0;j<count;j++){
  const k=j+offset,angle=2.4*j+.21*k,spread=j===0?0:sqrt(j/count);
  const pts=[A,B,C,D].map((p,i)=>{
   const w=width*spread*(i===3?.67:1);
   return [p[0]+w*cos(angle)+sin(i*4+k)*1.16,p[1]+(i===3?seed(k)*3:0)+.7*cos(k),p[2]+w*sin(angle)+1.16*sin(1.7*i+k)]
  });
  twig(whites[(k*7)%6],j===0?width*.89:width*(.12+seed(k)*.17),j===0?.34:.045,...pts,5)
 }
}
function face(t){
 form(skull,'d09171');form(noseMesh,'e09673');
 ball('efa382',20.2,2,0,2.75,2.55,3.25);
 ball('582727',17,-6,0,2.35,2.4,5.15);
 ball('bc6650',18.7,-7.4,0,1.4,.85,3.45);
 for(const k of sides){
  const blink=.14+.86*smooth(min(1,abs((t+1.6)%4.4-2.2)*12));
  ball('ca8466',-3,1,15*k,3.6,5.6,2.6,-.19);
  ball('ab664d',-2,1,17*k,1.9,3.35,.88);
  ball('dd8d70',11.4,1.1,9.1*k,4.3,4.8,4.5,.15);
  ball('884539',18.95,.36,2.95*k,1.35,.53,.74,.1);
  push(13.45,7.36,7.6*k,0,-.52*k);
  ball('794337',0,0,0,1.63,2.25*blink,3.56);
  ball('f1e4ce',.9,.05,0,1.05,1.64*blink,2.8);
  ball('384445',1.72,.05,-.13*k,.85,1.5*blink,1.53);
  ball('20171a',2.24,.04,-.1*k,.45,1.15*blink,1);
  ball('fffbeel',2.64,.52*blink,-.5,.28*blink);
  curve('d38a6e',.59,[.26,-.1,-3],[1.68,2.7*blink,-2],[1.73,2.85*blink,2],[.24,0,3],8);
  curve('b8775c',.30,[.35,-1.7,-2],[1,-2.3,-1],[1.05,-2.35,2],[-.2,-1.7,3],7);
  for(let i=0;i<8;i++)twig(whites[(i+2)%5],.63,.085,[1,3+i*.24,-4*k],[3,4.6+i*.34,-1*k],[2.6,5.2+i*.23,4*k],[0,2.35+i*.21,7*k],7);
  pop();
  // Thin, low-sitting wire spectacles, temples and bridge.
  const point=a=>[17.45-1.75*cos(a),3.7+4.23*sin(a),k*(8.1+5.33*cos(a))];
  for(let i=0;i<28;i++)rod('cb9f5cm',point(i*tau/28),point((i+1)*tau/28),.30);
  curve('ad804fm',.32,point(0),[8,5,k*15],[3,6,17*k],[-3,4,k*17],9);
  for(let i=0;i<7;i++){
   let x=-15+3.3*i,z=sqrt(max(0,1-(x/19)**2))*k*15.3;
   locks([x,16,z],[x-8,6,z+3*k],[x-5,-8,z+3*k],[x-9,-14-seed(i)*7,z],3.05,2,i+1)
  }
 }
 curve(bright,.39,[19,3.7,-2.8],[23,8,-2.4],[23,8,2.4],[19,3.7,2.8],10);
 form(mane,'c4c8cbf');
 // Flowing strands under the jaw. Different lengths and wave speeds break up the outline.
 for(let i=0;i<26;i++){
  const r=(i-12.5)/12.5,z=r*16,b=abs(r),wave=sin(3.7*t+i*.47),x=19.8-15*b*b;
  const tip=33-20*b*b+5*seed(i),length=48-21*b*b-5*seed(i*3);
  locks([x,-6+7*b,z],[x+10,-16,z*1.28],[tip-8+wave*4,-length+4,z*1.1],[tip+wave*2.7,-length,z*.82+2*wave],3+1.7*seed(i+31),3,i+12)
 }
 for(const k of sides){
  for(let i=0;i<5;i++){
   locks([20,-.8-.64*i,k*.9],[27,-.8-i,k*6],[20,-10-i,k*14],[15-i*.6,-4-1.12*i,k*(16+.8*i)],2.1,3,i+2)
  }
 }
 form(velvetHat,'97202dc');form(brim,'e1e2dbf');
 furRing(-1,18,0,19.1,18.7,5.6,98);furRing(-2,22,0,18,17.8,3.2,74);
 const y=12+sin(4*t)*1.6;
 ball('e5e2dcf',-43,y,0,7.2,8.4,7.5);furRing(-43,y+1,0,6.6,6.8,6.4,35);
}
function santa(t,kick){
 for(const k of sides){
  const z=13*k;
  ball('591926c',13,9,z,31,11,12,.06);ball(wine,36,8,z,11,11,10);
  push(44,-5,z,.44);
  ball('291b1c',0,0,0,9,15,9);ball('301e1b',6,-12,0,15,6,8.5,-.32);
  ball('d9d4c7f',0,6,0,11,4.35,10);furRing(0,7,0,10,9,4.2,34);
  rod('643a27',[-6,-2,k*6],[6,-2,k*7],1.7);box(gold,2,-2,k*8,3.1,2.9,.9);pop()
 }
 push(-11,9,0,.068+.036*sin(3.1*t)-.13*kick);
 form(parka,red);
 ball('2f1e1b',4,15,0,32.4,5.4,28.5,-.065);
 box(gold,36,14,0,1.8,5.3,7.5);box('35221d',38,14,0,.65,3,5.7);
 ball('d9d6cdf',3,-.25,0,35,6.7,29.8);
 furRing(3,2,0,34.4,29.3,7.5,108);
 for(let i=0;i<4;i++)ball(bright,35-i*1.82,21+i*6,2,1.45);
 ball('e2ded1f',-1,54,0,24,11,26);furRing(-1,57,0,23,25,12,95);
 push(4,70,0,-.095+.053*sin(t*3.1+.4)-.08*kick,-.09+.1*sin(t*1.9));
 face(t);pop();
 const hands=[];
 for(const sign of sides){
  const z=sign*24,h=24+3*sign+sin(t*3+sign)*2+kick*7;
  push(-5,47,z,-1.12,0,sign*.15);
  form(sleeveMesh,red);pop();
  ball('85182ac',8,20,z,10.6,10.65,10);
  push(8,20,z,Math.atan2(h-20,32));
  form(sleeveMesh,'ad2435c');
  for(let j=0;j<3;j++)ball('852132c',7+j*2,0,0,1.2,11-j*.2,11-j*.2,.2);
  push(31,0,0,-PI*.5);
  ball('dedacff',0,0,0,11.4,6,11.4);furRing(0,3,0,11,11,8,52);pop();
  ball('4a2d24',43,0,0,9.4,7.4,6.34);
  for(let j=0;j<4;j++)ball('503128',48.6,4.2-2.75*j,0,4,2.1,6.7,.1);
  ball('623e2c',43,5,-4*sign,6.7,3.3,3,.43);
  curve('ac8460',.38,[39,1,sign*6],[41,2,sign*7],[46,2,sign*7],[50,3,sign*6],9);
  hands.push(at(49,4,0));pop()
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
const lacquer=coachSurface(192,14,coachContour);
const lining=coachSurface(192,10,(u,v)=>coachContour(u,v,3.8),-1);
function hullEdge(level,w,r){
 return coachSurface(192,10,(u,v)=>{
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
 return coachSurface(144,14,(u,v)=>{
  const [x,y]=railPoint(u),[p,q]=railPoint(u+.0001),dx=p-x,dy=q-y;
  const taper=.32+.68*min(1,min(1-u,u)*12);
  const offset=(taper*h*cos(v*tau)+drop)/Math.hypot(dx,dy);
  return [x-offset*dy,y+offset*dx,w*taper*sin(v*tau)]
 })
}
const blade=railSurface(3.35,2.4,0),glide=railSurface(2.42,.61,-2.16);
const sackMesh=coachSurface(56,36,(u,v)=>{
 const a=tau*u,waist=exp(-((v-.805)**2)/.0038),body=sin(PI*(.03+.93*v))**.45;
 const fold=(.76*sin(11*a+6*v)+1.4*cos(7*a-4*v)+sin(4*a+v))*(.4+v*v);
 const r=(body*(1.09-.4*v)-.39*waist+.2*v**9);
 return [(29*r+fold)*cos(a)-8*v*v,78*v+v**6*(3*sin(a*5)+1.75*cos(a*3)),(19*r+fold)*sin(a)]
});
const copperTrim='824228m',bronze='9e612bm',brass='cc9246m',inlay='efd599m';
function brassLamp(t,side,kick){
 const z=side*33;
 curve(bronze,1.45,[82,18,z],[86,42,z],[111,44,z],[105,32,z],15);
 ball(brass,105,32,z,2.1);
 push(105,32,z,.11*sin(4*t+side*.4)+kick*.16,0,.065*sin(3*t));
 rod(brass,[0,0,0],[0,-5,0],.85);
 rod(copperTrim,[0,-8,0],[0,-4,0],7,1.9);
 ball(bright,0,-8,0,7.4,1.1,7.4);
 rod('ffa542l',[0,-20,0],[0,-8,0],4.6,5.75);
 ball('fffabfl',0,-14,0,5.2,6,5.2);
 for(let i=0;i<6;i++){
  const a=tau*i/6;
  rod(bronze,[6*cos(a),-8,6*sin(a)],[5*cos(a),-20,5*sin(a)],.61)
 }
 ball(brass,0,-20,0,6.1,1.25,6.1);
 rod(bronze,[0,-23,0],[0,-20,0],1.2,5.4);ball(bright,0,-23,0,1.33);
 const centre=at(0,-14,0);pop();return centre
}
function coach(t,kick){
 emit(lacquer,M,'83172aw');emit(lining,M,'441320w');
 emit(coaming,M,brass);emit(beads,M,inlay);emit(toe,M,bronze);emit(fineEdge,M,brass);
 box('512229w',-4,-24,0,76,4,32);
 box('5b1722c',-12,-6,0,29,9,29);
 box('77222ac',-39,14,0,5,27,32,.16);
 ball('e9e2d3f',-44,40,0,7,5,32,.16);
 const hands=santa(t,kick);
 let lamp;
 for(const sign of sides){
  push(-68,-16,sign*16,-.02*sign+.014*sin(3*t),sign*.1,0,sign===1?1:.94);
  emit(sackMesh,M,sign>0?'955732c':'8e382cc');
  ball('542d22',-7,75,0,11,2,7);
  for(const yy of [62,64])ball('c79451',-5,yy,0,9.3,1.35,6.9);
  for(const k of sides){
   const f=sign*k;
   curve(brass,.75,[-5,62,7*sign],[-6+f*16,70,10*sign],[-3+f*16,55,12*sign],[-5,62,7*sign],8);
   curve(brass,.74,[-5,62,7*sign],[2+f*8,59,15*sign],[f*10,50,16*sign],[f*8,42+k*5,18*sign],9);
   ball(brass,f*8,42+k*5,18*sign,1.25)
  }
  pop();
  // Enamel medallion and gilt filigree. Both sides are finished.
  const z=sign*40;
  ball(brass,-4,-17.5,z,10.8,10.8,2);
  ball('173144m',-4,-17.5,z+sign*1.1,9.5,9.5,1.7);
  for(let i=0;i<8;i++){
   const a=tau*i/8,r=i%2?5:8.4;
   rod(inlay,[-4,-17.5,z+sign*2.85],[-4+r*cos(a),-17.5+r*sin(a),z+sign*2.85],1.45,.14)
  }
  ball('fff4c2l',-4,-17.5,z+sign*3.1,1.9);
  for(const k of sides){
   const p=(x,y,d=0)=>[-4+k*x,y,z+sign*d];
   curve(brass,1.03,p(10,-17),p(32,-4),p(61,-32),p(69,-3,-.95),17);
   curve(inlay,.78,p(69,-3,-.95),p(70,7,-.95),p(55,-1),p(64,-5),10);
   curve(brass,.84,p(25,-14),p(45,-28),p(49,-14),p(42,-17),10);
   for(let j=0;j<4;j++)ball(inlay,...p(16+j*6,-21+j*.2),.82);
   // Front and rear braces form a pair of opposed volutes.
   const zz=sign*32;
   curve(copperTrim,2.48,[k*60,-26,zz],[k*53,-41,zz],[k*74,-42,zz],[k*73,-49,zz]);
   curve(brass,1.95,[k*59,-27,zz],[k*52,-34,zz],[k*25,-51,zz],[k*12,-49,zz]);
   curve(brass,1.13,[k*61,-42,zz],[k*60,-50,zz],[k*43,-49,zz],[k*49,-41,zz],8)
  }
  push(0,0,sign*32);emit(blade,M,brass);emit(glide,M,'a4b5c3m');
  ball(bright,103,-17,0,1.79);ball(brass,-113,-34,0,1.56);pop();
  const centre=brassLamp(t,sign,kick);
  if(sign===-1)lamp=centre
 }
 parcel(-58,56,-6,14,12,14,'1d5046c',-.09);
 parcel(-84,59,8,13,11,12,'a3302dc',.11);
 parcel(-74,77,3,11,8,10,'203d58c',-.11);
 parcel(-54,34,21,10,9,12,'22483ec',.17);
 return {hands,lamp}
}

// Antlers have an outer beam, palm-like brow tines and a separate second fork.
function rack(k){
 push(-1,7,5*k,0,.1*k,.19*k,1.02+.061*k);
 const ivoryTip='decc9c',root='765237',beam='a57b50',tip='c5a36d';
 twig(root,2.1,1.55,[0,0,0],[-3,5,0],[-4,9,2*k],[-11,13,4*k]);
 twig(beam,1.65,1.18,[-11,13,4*k],[-25,17,7*k],[-29,17,10*k],[-31,27,11*k],9);
 twig(tip,1.2,.12,[-31,27,11*k],[-33,34,11*k],[-28,38,10*k],[-24,41,9*k]);
 twig(tip,1.1,.09,[-29,22,10*k],[-39,26,10*k],[-37,31,9*k],[-39,36,9*k]);
 twig(ivoryTip,.89,.1,[-31,28,11*k],[-28,31,10*k],[-25,31,10*k],[-22,36,11*k]);
 twig(beam,1.22,.13,[-18,15,6*k],[-21,24,7*k],[-16,22,7*k],[-15,33,7*k]);
 twig(tip,.85,.1,[-19,21,6*k],[-21,24,6*k],[-23,25,7*k],[-22,28,9*k]);
 twig(beam,1.4,.65,[-4,7,2*k],[0,13,3*k],[5,11,4*k],[9,16,5*k]);
 twig(tip,.81,.1,[9,15.7,5*k],[12,18,5*k],[11,22,4*k],[12,24,5*k]);
 twig(tip,1.09,.1,[5,13,4*k],[6,16,4*k],[4,20,3*k],[7,22,3*k]);
 twig(tip,.87,.1,[-5,9,3*k],[-6,13,4*k],[-4,16,4*k],[-5,18,4*k]);
 if(k===-1){
  twig(beam,1.6,.79,[-1,4,0],[4,7,0],[6,7,1],[12,6,2]);
  for(let i=0;i<3;i++)twig(tip,1,.1,[8+i*2,6,1],[10+i*2,7,1],[11+i*2,9,1],[11+i*2,11-i,1])
 }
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
 const flex=smooth((y+42)/24),theta=(front?-.31:.61)+dx*.016+flex*(front?.19:.29);
 const elbow=[x+17*sin(theta),root[1]-17*cos(theta),z];
 const mid=joint(elbow,hoof,front?18:20,front?21:22,front?1:-1);
 const ankle=mid.map((v,i)=>.27*v+.73*hoof[i]);
 return {root,elbow,mid,ankle,hoof,flex}
}
function limb(k,front,p,coat){
 const {root,elbow,mid,ankle,hoof,flex}=legPose(k,front,p);
 const thigh=front?6.7:8.9;
 chain(coat,thigh,[...root,thigh],[...elbow,front?4.7:5.7]);
 const center=root.map((v,i)=>(v+elbow[i])*.5);
 ball(coat,...center,thigh,14,thigh*.75,Math.atan2(elbow[0]-root[0],root[1]-elbow[1]));
 chain(front?'755745f':'695043f',3.3,[...elbow,front?4.8:5.65],[...mid,2.38]);
 chain('493329f',1.55,[...mid,2.25],[...ankle,1.58],[...hoof,1.9]);
 rod('d4c3a9',ankle,hoof,1.72,2.21);
 push(...hoof,-.04-.62*flex+.11*sin(p));ball('332a28',.65,-1.65,0,3.8,2.75,2.47);
 for(const sign of sides)ball('574635',1.3,-3.15,sign*1.12,3.65,1.1,1.28);
 ball('40342c',-1.97,1.64,0,1.1,1.7,1.31);pop()
}

// The rib cage narrows before the hindquarters. The muzzle, cheekbone and
// dewlap are separate continuous surfaces so the head can nod in the bridle.
const reindeerBody=loft([[-40,7,0,.3,.3],[-38,6,0,7,8],[-34,5,0,12.4,11],[-26,4,0,15,13],[-17,4.7,0,12.9,11.3],[-11,3.8,0,12.8,11.8],[0,2.1,0,14.4,13.2],[11,2,0,15.9,13.8],[19,3.2,0,16.3,13.3],[27,4.4,0,14.6,11.4],[32,5.5,0,11,8.4],[35,7,0,5,4],[36,9,0,.2,.3]]);
const deerNeck=loft([[-13,3,0,2,3],[-8,4,0,10,9],[0,5,0,14,12],[8,7.5,0,14,11.2],[17,12,0,11,9],[24,16,0,8,7.1],[30,20,0,6,6],[33,20,0,4,5]],true);
const stagHead=loft([[-10,1,0,.4,.4],[-8,.8,0,6,6],[-4,.4,0,9,7.75],[1,1.2,0,9.3,7.9],[5,1.65,0,8.25,7.6],[10,1.1,0,6.65,6.2],[13,.65,0,5.3,5.2],[18,-.3,0,4.9,4.9],[23,-.8,0,4.7,4.9],[26,-.95,0,3.7,4.71],[27,-1,0,2,3.3],[27.5,-1,0,.25,.3]]);
const earBase=loft([[-15,0,0,.2,.1],[-12,.25,0,2,.98],[-8,.4,0,3,1.5],[-5,.25,0,3.15,1.7],[-2,0,0,2.5,1.4],[0,0,0,.4,.3]]);
function stag(p,id,t,kick){
 const coat=['765543f','523e34f','816450f','644638f','906c56f','6a5043f'][id],lightFur='cec1aaf',dark='382a25f';
 form(reindeerBody,coat);
 ball('af947af',7,-9.65,0,16,3.8,8.2,.01);
 ball(lightFur,-36,8,0,5,7.7,9,-.35);
 push(-37,12,0,-.52+.16*sin(p));
 ball(ivory,-5,0,0,7,3.3,3.4);twig(ivory,2.6,.2,[-5,0,0],[-10,1,0],[-12,0,0],[-15,-1,0]);pop();
 for(const k of sides){
  limb(k,false,p+.46*k,coat);limb(k,true,p-2.67+.55*k,coat);
  const z=k*14;
  curve('352326',2.24,[-8,16.8,0],[-9,17,z*1.36],[-11,-11,z*1.13],[-11,-11,0],18);
  curve('9c6a43',.49,[-7,17.4,0],[-8,17,z*1.43],[-10,-11,z*1.19],[-10,-12,0],15);
  chain('3e271b',1.57,[-33,7,z*.85],[-10,4,z*1.08],[13,5,z*1.04],[29,7,z*.9]);
  chain('ad7d48',.42,[-33,8,z*.94],[-10,5,z*1.16],[13,6,z*1.14],[29,8,z]);
  const buckle=k*16;
  for(let d of sides){
   rod(gold,[-10+d*2.7,.5,buckle],[-10+d*2.7,7,buckle],.55);
   rod(gold,[-13,3.7+d*3.1,buckle],[-7,3.7+d*3.1,buckle],.55)
  }
  rod(bright,[-10,4,buckle],[-7,4,buckle],.49);
  for(let j=0;j<5;j++)ball(gold,j*4-4,4.2,k*15.3,.51)
 }
 push(19.2,5,0,-.17+.083*sin(p-.8)+.065*kick);
 form(deerNeck,'8a7057f');
 for(const k of sides){
  const n=14;
  for(let j=0;j<n;j++){
   const a=j/n,z=k*(a*10.4),r=seed(j)*3;
   const shade=['d6cbb9f','e5decff','b9aa96f','c8c0aff'][j%4];
   const start=[23-5*a*a,21-r,z*.68],end=[14-9*a*a+r,-7-4*sin(3*a)-r,z*1.09+sin(j)*1.5];
   twig(shade,1.6+r*.36,.16,start,[26-6*a*a,10,z*1.24],[24-8*a*a+r,2,z*1.35],end,6)
  }
  chain('461e1c',2.1,[4,22,0],[6,19,k*8],[12,13,k*11],[21,9,k*10],[24.5,7,0]);
  chain('892428',1.57,[3.2,22,0],[5.3,19,k*8.95],[12,13,k*12],[21,9,k*11],[25.5,7,0]);
  for(let i=0;i<4;i++){
   const a=i/3;ball(gold,8+14*a,16.5-8*a,k*(10.3+2.7*sin(a*2.5)),1.18);
  }
  push(20,8,k*12,.25*sin(p+k));
  rod(gold,[0,0,0],[0,-3,0],.46);
  ball(bright,0,-4,0,2.19,2.3,2.1);ball('452e21',0,-5,1.9*k,.7,.56,.27);pop()
 }
 push(20,28,0,-.082+.106*sin(p-1.4),.072*sin(t*2+id));
 form(stagHead,coat);
 ball('baa88ef',17,-4.55,0,9.8,1.82,4.3,-.094);
 ball('312721',25.7,-.02,0,3.16,3.41,4.93,-.2);
 const bits=[];
 for(const k of sides){
  push(-3,6,k*5,-.4+.11*sin(t*2+id+k),.57*k);
  form(earBase,'89654ef');ball('c2a184f',-7,.59,k*1.12,6.3,1.71,.83);pop();
  ball('161518',26.7,-.02,3.85*k,1.75,1,1.01,.36);
  twig(dark,.4,.16,[26,-3,k*3.8],[22,-3.3,k*5],[18,-4.1,k*4.86],[15,-4,k*4.43]);
  ball('bda281f',5.51,3.65,k*6.7,4.28,3.5,1.46,.04);
  ball('392b21',6.3,4.34,k*7.54,3.1,2.25,1.15,.24);
  ball('150f0b',6.1,4.11,k*7.96,2.18,1.69,1.15);
  ball('eef1f7l',6.85,4.87,k*8.96,.415);
  twig('382d29',.62,.12,[8.6,4.25,8*k],[7,6.2,9*k],[5.4,6.5,k*9],[1.55,5.8,k*7]);
  rack(k);
  chain('442621',.86,[-3,9,k*5],[0,0,k*8.25],[16,-3.5,k*5.4],[16,2.2,k*4.9],[16,5,0]);
  ball(gold,16,-3.5,k*5.6,1.89);
  ball('362520',16,-3.5,k*6.45,1.22);
  bits.push(at(16,-3.5,k*6.3))
 }
 pop();pop();return bits
}


const audio=window.teamAudio;
const halo=document.createElement('canvas');cv.before(halo);halo.id='halo';const h=halo.getContext('2d');
let last=performance.now(),time=0,age=0,paused=false,rest=0,frameId,
 shock=100,wd=0,ht=0,dpr=1,F=1;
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
function wake(){if(!frameId&&!document.hidden)frameId=requestAnimationFrame(frame)}
function restart(){
 clearTimeout(rest);time=0;rest=0;last=performance.now();paused=reduced.matches;
 audioButton.hidden=paused||!audio||audioButton.disabled;
 if(paused)audio?.stop();else audio?.restart();
 wake()
}
function frame(now){
 frameId=0;const dt=min(.08,max(0,(now-last)/1000));last=now;
 const dir=-1,portrait=wd<ht*.86,duration=14.8;
 if(!paused){age+=dt;time+=dt;shock+=dt}
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);h.clearRect(0,0,wd,ht);
 if(time>=duration){
  audio?.stop();
  if(!reduced.matches){rest=setTimeout(restart,(48+44*Math.random())*1000)}
  return
 }
 const progress=paused ? .51 : time/duration, t=age, kick=shock<3?sin(PI*min(1,shock/2.6))**2:0;
 const u=portrait?-.29+1.66*progress:-.16+1.44*progress;
 const xFraction=1-u;
 const near=gaussian(u-.53,.415);
 const orbRect=orb.getBoundingClientRect(),top=orbRect.top+.059*orbRect.width;
 const wScale=min(wd/(portrait?892:1280),ht/680,1.45);
 const scale=wScale*(.63+.39*near);
 const cx=(xFraction-.5)*wd;
 // Each pair samples its own stretch of the flight path.
 function altitude(x){
  const X=.5+x/wd;
   const apex=max(portrait?min(ht*.246,top-29):scale*123+9,top*.57);
   const along=gaussian(X-.50,.334);
   return apex+(1-along)*(portrait?.24:.325)*ht-kick*min(55,ht*.069)*(1-.82*along)
 }
 const zAngle=dir*(.12*cos(u*5.2)+.04), yaw=PI+zAngle;
 const pitch=-.07+.07*sin(u*4), origin=ht/2-altitude(cx);
 M=pose(cx,origin,0,0,yaw,pitch,scale);
 const assembly=M;
 function locate(x,z,dy,roll=0,sc=1){
  const p=at(x,0,z),X=p[0],localY=(ht/2-altitude(X)-origin)/scale;
  const slope=Math.atan((altitude(X-3)-altitude(X+3))/6)*dir;
  push(x,localY+dy,z,slope+roll,0,0,sc)
 }
 const float=paused?0:3.1*sin(t*3.1);
 locate(-219,0,float,.024*sin(3.1*t-.3)+kick*.06);
 const couplings=[at(79,2,-33),at(79,2,33)];
 const {hands,lamp}=coach(t,kick);pop();
 let previous=hands,trace=couplings;
 for(let pair=0;pair<3;pair++){
  let bits=[],hitch=[];
  for(let n=0;n<2;n++){
   const id=pair*2+n,sign=n?1:-1;
   const p=t*(7.72+.115*sin(id*4.12))+[0,2.45,1.33,4.76,3.8,1.72][id];
   const bob=4.2*sin(p-.35)+1.85*sin(p*2)+1.9*sin(t*3+id);
   locate(-43+pair*142-sign*24+2.6*cos(p),sign*(38+pair*5),10+pair*2+bob+sign*10+kick*(6+pair*3),.062*sin(p+.7)+.035*kick,1-.026*(id%3));
   bits.push(stag(p,id,t,kick)[n]);hitch.push(at(-8,4,sign*12));
   pop()
  }
  M=I;
  for(let j=0;j<2;j++){
   const tether=(start,to,sag,r,color)=>{
    const point=f=>start.map((v,k)=>v*(1-f)+to[k]*f-(k===1?sag*scale:0));
    curve(color,r*scale,start,point(.31),point(.7),to,12)
   };
   tether(previous[j],bits[j],15+3*sin(t*4+pair+j),1.04,'e7ae60m');
   tether(trace[j],hitch[j],8+2*sin(t*4+j),1.48,'ac6439');
  }
  previous=bits;trace=hitch;M=assembly
 }
 const opacity=smooth((1-progress)*8);
 gl.uniform1f(uAlpha,opacity);gl.uniform3fv(uLamp,lamp);
 renderLit(cx,origin,scale);
 const screen=p=>[wd*.5+p[0]*F/(F-p[2]),ht*.5-p[1]*F/(F-p[2])];
 const [lx,ly]=screen(lamp);
 h.globalAlpha=opacity;lightSpot(lx,ly,scale*76,.76+.07*sin(12*t),'255,167,62');
 {
  const trail=screen(at(-313,float,0));
  for(let i=0;i<62;i++){
   const a=(i*.618+t*.54)%1,dx=dir*a*284*scale;
   const px=trail[0]-dx,py=altitude(px-wd/2)+(trail[1]-altitude(trail[0]-wd/2))+scale*(sin(i*65+2*t)*(4+22*a)+a*46);
   const radius=scale*(.95+1.5*(i%7===0))*(1-a*.45);
   h.fillStyle='rgba(255,215,144,'+((1-a)*(.63+.3*sin(t*6+i)))+')';h.beginPath();h.arc(px,py,radius,0,tau);h.fill()
  }
  {
   const edge=orbRect.width*.397,ox=orbRect.left+.5*orbRect.width,oy=orbRect.top+.457*orbRect.width;
   const a=Math.atan2(ly-oy,lx-ox);
   lightSpot(ox+cos(a)*edge,oy+sin(a)*edge,min(wd,ht)*.127,.48*gaussian(hypot(lx-ox,ly-oy)-edge,105)+.21*kick,'255,199,115')
  }
 }
 const covered=hypot(lx-wd/2,ly-(orbRect.top+orbRect.width*.457))<orbRect.width*.39;
 if(!paused)audio?.music((lx-wd/2)/(.55*wd),opacity*(covered?.26:.48+.5*near),progress>.34,time);
 if(!paused)wake()
}
$('flakes').addEventListener('click',()=>{
 if(!reduced.matches&&$('flakes').getAttribute('aria-pressed')==='false'){
  if(rest||time>11.8){restart();time=2.7}
  shock=0
 }
});
document.addEventListener('visibilitychange',()=>{

 if(!document.hidden){last=performance.now();if(!rest)wake()}
});
addEventListener('resize',()=>{size();if(!rest)wake()});
reduced.addEventListener('change',restart);size();restart()
})();
