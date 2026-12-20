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
shader(gl.VERTEX_SHADER,`
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec4 a;
layout(location=3) in vec4 b;
layout(location=4) in vec4 c;
layout(location=5) in vec4 tint;
layout(location=6) in vec2 taper;
uniform vec3 frame;
out vec3 N,P;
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
 float w=frame.z-P.z;
 gl_Position=vec4(2.*P.xy*frame.z/frame.xy,-P.z,w);
}`);
shader(gl.FRAGMENT_SHADER,`
in vec3 N,P;
flat in vec4 paint;
uniform vec3 lamp;
uniform float alpha;
out vec4 frag;
void main(){
 vec3 n=normalize(N),l=normalize(vec3(.45,.88,.62)),v=vec3(0.,0.,1.);
 vec3 albedo=pow(paint.rgb,vec3(2.2));
 float metal=clamp(paint.a,0.,1.);
 float edge=pow(1.-clamp(dot(n,v),0.,1.),2.55);
 vec3 ll=lamp-P;
 float near=1./(1.+dot(ll,ll)/max(1.,2250.));
 vec3 light=vec3(.35,.34,.42)+vec3(1.,.86,.68)*max(0.,dot(n,l))+
 vec3(.32,.43,.70)*max(0.,dot(n,normalize(vec3(-.6,.7,-.4))))+
 vec3(1.,.43,.09)*near*(.4+max(0.,dot(n,normalize(ll))));
 float h=max(0.,dot(n,normalize(l+v)));
 vec3 color=albedo*light+vec3(1.,.84,.6)*(.05+.9*metal)*pow(h,12.+42.*metal);
 color+=edge*mix(vec3(.20,.24,.34),vec3(.72,.41,.13),metal)*(.54+.46*n.y);
 if(paint.a>1.5)color=paint.rgb*1.65;
 frag=vec4(pow(clamp(color,0.,1.),vec3(.45455))*alpha,alpha);
}`);
gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
const uni=k=>gl.getUniformLocation(program,k), uFrame=uni('frame'),uLamp=uni('lamp'),uAlpha=uni('alpha');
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
 const data=new Float32Array(5000*18),buf=buffer(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
 for(let i=0;i<5;i++)attr(i+2,i===4?2:4,18,4*i,1);
 return {data,k:0,draw(){
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,this.k);
  gl.drawElementsInstanced(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0,this.k/18);this.k=0
 }}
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
 if(!rgba){let n=parseInt(color.slice(0,6),16);rgba=[(n>>16)/255,(n>>8&255)/255,(n&255)/255,color[6]==='m'?1:color[6]==='l'?2:0];shades.set(color,rgba)}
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
const gold='efae49m',bright='ffda83m',ivory='fff1d2',red='d92332',wine='8a1029',boot='291b25',leather='49242a',light='ffe0a2l',sides=[-1,1];
function parcel(x,y,z,w,h,d,color,angle){
 push(x,y,z,angle,.14);
 box(color,0,0,0,w,h,d);box(color,0,h-2,0,w+1,2.4,d+1);
 box(gold,0,0,0,2.1,h+.7,d+1.4);box(gold,0,0,0,w+1.35,h+.85,2);
 for(const k of sides)curve(bright,.98,[0,h,0],[k*13,h+3,-2],[k*8,h+13,3],[0,h,0],8);
 pop()
}
function santa(t,kick){
 // Pelvis stays planted on the cushion, bent legs reach down to the footboard.
 for(const k of sides){
  const z=13*k;
  chain(wine,11,[-9,12,z],[26,15,z],[40,11,z,10]);
  chain(red,9,[40,11,z],[48,-4,z]);
  chain(boot,9,[47,-2,z],[50,-17,z]);
  ball(boot,57,-17,z,15,7,9,.07);ball(ivory,46,1,z,10,5,10,.23);
  box(gold,51,-8,z+k*9,4,3,1)
 }
 push(-11,11,0,.085+.039*sin(3.1*t)-.13*kick);
 ball(red,3,22,0,29,33,25,-.17);ball(wine,-7,7,0,25,14,24);
 ball(boot,5,15,0,29.3,6,25.9,-.08);
 box(gold,32,14,0,2.8,5.6,7);box(boot,35,14,0,.7,3,4);
 for(const k of sides){
  ball(red,-3,38,k*20,13,16,12);
  for(let i=0;i<10;i++)ball(ivory,-19+i*5,1.8+2*sin(.45*i),k*(16+5*sin(i*.36)),5.7,5,5)
 }
 // Knit cap, face, spectacles and layered curls of the beard.
 push(2,59,0,-.045+.048*sin(t*3.1+.4)-.07*kick,-.095+.075*sin(t*1.9));
 ball('eea477',1,5,0,19.5,21,19.8);
 ball('f58759',20,4,0,6.6,5.9,6.5);ball('ffc594',23,6,2,2.1);
 ball('5b1826',19,-4,0,3,4.7,6);
 for(const k of sides){
  ball('f29271',12,3,12*k,6,5,5);
  ball('fff5e3',-9,3,k*14,10,14,7);
  ball(boot,16.9,10,k*9.5,2.2,2.65,2.3);ball(light,18.4,11,k*10,.76);
  ball(ivory,14,14,k*10,3.8,2.3,6.7,.12,0,k*.2);
  rod(gold,[16,6,k*15],[-5,7,k*19],.65);
  for(let i=0;i<14;i++){
   const point=a=>[19.8-k*1.5*cos(a),7+4*sin(a),k*10+4.4*cos(a)];
   rod(bright,point(i*tau/14),point((i+1)*tau/14),.57)
  }
  for(let j=0;j<5;j++){
   let f=j/4;ball('fff4e2',-5+21*f,-4-10*f,k*(17-6*f),8,12,6,.46)
  }
  ball(ivory,20,-1,k*8,6,4.3,10,.14,.18*k,-.23*k)
 }
 ball('eadaca',8,-16,0,15,17,17,.42);
 for(let j=0;j<7;j++){
  const f=(j-3)/3;
  ball('fff5df',14-4*abs(f),-21+7*abs(f),f*13,7,15-3*abs(f),5.4,.46+.055*sin(6*t+j))
 }
 chain(red,10,[0,20,0,20],[-7,30,0,15],[-22,34,1,10],[-34,28+2*sin(t*4),3,5],[-40,19+3*sin(t*4-.4),5,1.9]);
 for(let j=0;j<21;j++)ball(ivory,20*cos(tau*j/21),19+1.5*cos(tau*j/21),19*sin(tau*j/21),5,5.8,5);
 ball(ivory,-41,17+3*sin(t*4-.45),5,8);pop();
 const hands=[];
 for(const sign of sides){
  let z=sign*25,h=28+4*sign+sin(t*3+sign)*2+kick*7;
  chain(red,11,[-1,39,z],[15,23,z*1.27],[41,h,z]);
  ball('ef343b',12,25,z*1.29,12,11,10);
  ball(ivory,39,h,z,6,11,11,.16);
  ball('41202a',49,h+1,z,10,8,7);ball(leather,49,h+7,z-sign*3,5);
  hands.push(at(53,h+3,z))
 }
 pop();return hands
}

function coach(t,kick){
 box('692328',-6,-23,0,85,5,36);
 box('8c2533',-12,-6,0,29,9,29);
 box('a82337',-39,14,0,5,27,32,.16);
 const hands=santa(t,kick);
 for(const sign of sides){
  const z=sign*18;
  ball(sign>0?'ad5931':'77302c',-73,12,z,28,40,20,.14);
  chain('b36334',8,[-76,33,z,18],[-79,48,z,8],[-82,56,z,14]);
  ball(gold,-79,45,z,12,4,11);
  curve(bright,1.3,[-74,43,z],[-48,35,z+sign*16],[-65,32,z+sign*23],[-68,14,z+sign*20])
 }
 parcel(-58,61,-5,15,12,13,'23675e',-.12);
 parcel(-84,65,7,13,11,11,'c33226',.15);
 parcel(-72,82,0,10,8,11,'315481',-.1);
 parcel(-53,42,21,11,11,10,'196560',.17);
 for(const sign of sides){
  const z=sign*36;
  // Curved walls with a low cutout so the seated pose stays legible.
  let prev;
  for(let i=0;i<42;i++){
   const u=i/41,x=-96+180*u,y=-9+48*(1-u)**5+33*u**8,lo=-29+7*(2*u-1)**6;
   box(i%2?'a50f29':'ad1429',x,(y+lo)/2,z,2.4,(y-lo)/2,3.8);
   if(prev)rod(bright,prev,[x,y,z],2.65);
   prev=[x,y,z];ball(gold,x,y,z,2.67)
  }
  chain(gold,2.35,[-95,39,z],[-98,22,z],[-94,-14,z],[-87,-26,z],[-74,-29,z],[66,-29,z],[78,-27,z],[85,-13,z],[85,20,z]);
  const out=z+sign*4.3;
  for(let k of sides){
   curve(gold,1.45,[k*8,-20,out],[k*42,-9,out],[k*70,-31,out],[k*75,1,out]);
   curve(bright,1.3,[k*75,1,out],[k*75,15,out],[k*63,-2,out],[k*72,-3,out],9);
   chain(gold,2.7,[k*57,-26,z],[k*53,-41,z],[k*64,-50,z]);
   chain(gold,2.25,[k*49,-26,z],[k*22,-46,z],[k*4,-50,z])
  }
  for(let a=0;a<8;a++)rod(bright,[0,-19,out],[7*cos(PI*a/4),-19+7*sin(PI*a/4),out],1.7,.35);
  ball(light,0,-19,out,2.6);
  curve(bright,3.2,[-110,-41,z],[-99,-54,z],[-37,-50,z],[65,-50,z]);
  curve(gold,3.3,[65,-50,z],[125,-50,z],[122,-5,z],[100,-10,z]);
  curve(bright,2.5,[100,-10,z],[88,-13,z],[99,-26,z],[103,-18,z]);
  curve(gold,2.4,[75,6,z],[80,41,z],[117,42,z],[100,19,z])
 }
 const lx=102+3*sin(4*t),ly=18+sin(5*t);
 rod(gold,[90,33,31],[lx,ly+8,31],1.1);
 ball(light,lx,ly,31,5.5,8,5.5);ball(gold,lx,ly+8,31,7,3,7);ball(gold,lx,ly-8,31,6.7,2.2,6.7);
 for(let k of sides)rod(gold,[lx+k*5,ly-8,33],[lx+k*5,ly+8,33],.8);
 return {hands,lamp:at(lx,ly,31)}
}
function rack(k){
 push(-1,8,5*k,0,.12*k,.24*k);
 chain(bright,1.5,[0,0,0,2.1],[-6,10,3*k,1.9],[-21,13,6*k],[-32,20,7*k,1.35],[-38,32,8*k,.35]);
 chain(gold,1.25,[-28,17,7*k],[-28,26,8*k],[-23,35,9*k,.28]);
 chain(bright,1.2,[-35,26,8*k],[-44,30,9*k,.28]);
 chain(bright,1.3,[-17,13,6*k],[-19,20,5*k],[-15,28,4*k,.28]);
 chain(bright,1.2,[-5,9,3*k],[5,11,3*k],[10,21,3*k,.32]);
 chain(gold,1,[5,12,3*k],[3,19,k,.3]);pop()
}
function limb(k,front,p,coat){
 const a=sin(p),fold=(1-cos(p))/2,z=k*8;
 // Hip, stifle and hock flex in opposition. The fore knee folds backwards in recovery.
 const theta=front?.26+.78*a:.52+.49*a;
 const phi=front?.03+.98*a-1.42*fold:-.55+.87*a-.34*fold;
 const psi=front?phi+.05-.37*fold:.12+1.09*a+.5*fold;
 const next=(v,l,r)=>[v[0]+l*sin(r),v[1]-l*cos(r),z];
 const root=[front?22:-25,1,z],knee=next(root,front?19:17,theta),ankle=next(knee,front?18:16,phi),hoof=next(ankle,front?10:14,psi);
 chain(coat,5,[...root,front?7:10],[...knee,front?4:5.7]);
 chain(front?'ac7145':'965735',3.3,[...knee,front?3.7:5.2],[...ankle,2.5]);
 chain('e2bb88',2.2,ankle,hoof);
 push(...hoof,psi*.6-.13);ball(boot,1,-2,0,4.7,3.5,3.35);ball('876149',1,-4,0,4,.9,3.25);pop()
}
function stag(p,id,t,kick){
 const coat=['a8693d','864326','a76139','96502a','bc7846','995834'][id];
 const lightFur='f4d5a5';
 ball(coat,-2,3,0,37,15,13.4);ball(coat,-24,3,0,17,16,14.4);ball(coat,22,4,0,16,16,14);
 ball('e7b784',-1,-5,0,23,7,10);
 ball(ivory,-40,12+sin(p)*2,0,10,4.5,5,-.4+.22*sin(p));
 for(const k of sides){
  limb(k,false,p+.51*k,coat);limb(k,true,p+2.55+.59*k,coat);
  const z=k*14;
  curve(leather,2.6,[-9,18,0],[-10,17,z*1.35],[-10,-11,z*1.25],[-10,-12,0]);
  chain(gold,1.05,[-34,8,z*.84],[-10,4,z*1.14],[13,5,z],[29,7,z*.9]);
  ball(bright,-10,5,z*1.17,3.3,3.3,1.5)
 }
 push(20,6,0,.075*sin(p-.8)+.065*kick);
 chain(coat,10,[1,1,0,14],[12,14,0,11],[21,26,0,8]);
 ball(lightFur,17,12,0,8,17,10,-.44);
 for(let j=0;j<5;j++)ball(ivory,21-j*1.6,17-j*4,0,5,8,8,-.25);
 for(const k of sides){
  chain('a61721',2.85,[4,21,0],[6,19,k*8],[12,13,k*11],[21,9,k*8],[24,8,0]);
  for(let i=0;i<3;i++)ball(bright,9+6*i,16-3.5*i,k*(i===1?12:10),1.85)
 }
 ball(gold,25,5,0,3.9);ball(boot,25,2.2,0,1.35);
 push(22,28,0,-.12+.1*sin(p-1.4),.065*sin(t*2+id));
 ball(coat,2,1,0,12,10,9);ball(coat,12,-2,0,13,6,7,-.19);
 ball(lightFur,16,-6,0,9,3.5,6,-.15);
 ball('36212a',23,-3,0,4,4,6);
 const bits=[];
 for(const k of sides){
  ball(lightFur,-9,7,k*8,9,3.3,3.5,-.46,-k*.48);
  ball(boot,7,4,k*7.9,2.15,2.3,1.8);
  ball(light,7.9,4.75,k*9.3,.73);
  rack(k);
  chain(leather,1.1,[-3,9,k*5],[0,0,k*9],[15,-4,k*7],[15,2,k*5]);
  ball(gold,14,-4,k*7,1.9);
  bits.push(at(14,-4,k*7))
 }
 pop();pop();return bits
}
// Sound is requested by default. A browser can keep the context suspended until
// a gesture. Only the sound button changes the listener's choice.
let ac,pan,level,voice,ready=false,sounded=false,nextRing=0,ringNo=0,voiceOn=true;
let firstCall=true,muted=false;
const supportsAudio=!!(window.AudioContext && AudioContext.prototype.createStereoPanner);
function silence(){
 ready=false;
 if(ac&&level)level.gain.setTargetAtTime(0,ac.currentTime,.025)
}
async function activate(){
 if(!supportsAudio||muted||reduced.matches)return;
 if(ac?.state==='running'&&ready)return;
 try{
  if(!ac){
   ac=new AudioContext();pan=ac.createStereoPanner();level=ac.createGain();level.gain.value=0;
   pan.connect(level).connect(ac.destination);
   prepareHarness();
   fetch('ho.wav').then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b)).then(b=>voice=b)
    .catch(error=>console.warn('Hlas se nepodařilo načíst',error))
  }
  // Retry directly inside a gesture even if a previous resume is still pending.
  if(ac.state!=='running')await ac.resume();
  if(muted||reduced.matches||ac.state!=='running'||ready)return;
  ready=true;nextRing=0;
  if(firstCall&&(rest||time>11.8))restart()
 }catch(error){
  if(error.name!=='NotAllowedError')console.warn('Zvuk není dostupný',error)
 }
}
function gesture(e){
 if(!e.isTrusted||audioButton.contains(e.target)||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.type==='keydown'&&!['ArrowLeft','ArrowRight','+','=','-','Enter',' '].includes(e.key))return;
 if(e.type==='pointerdown'&&(e.pointerType!=='mouse'||e.button!==0))return;
 if(e.type==='pointerup'&&e.pointerType==='mouse')return;
 activate()
}
// A loose clapper strikes a slotted shell. The split modes beat against each
// other. A short filtered noise pulse gives the attack and the harness rustle.
let bells, harness;
const randomBetween=(a,b)=>a+(b-a)*Math.random();
function makeBell(fundamental){
 const sr=ac.sampleRate,buffer=ac.createBuffer(1,Math.ceil(sr*.57),sr);
 const pcm=buffer.getChannelData(0);
 // Mode frequency relative to the shell, amplitude and decay time in seconds.
 const modes=[[1,.36,.069],[1.028,.24,.086],[1.71,.56,.117],[1.75,.41,.098],
              [2.41,.4,.073],[3.16,.31,.053],[4.28,.2,.035],[5.39,.12,.026]];
 for(const [ratio,strength,decay] of modes){
  const hz=fundamental*ratio*randomBetween(.994,1.006);
  if(hz>sr*.43)continue;
  const phase=randomBetween(0,tau),step=tau*hz/sr,damp=exp(-1/(sr*decay*randomBetween(.87,1.12)));
  let amp=strength*randomBetween(.72,1.12);
  for(let i=0;i<pcm.length;i++,amp*=damp)pcm[i]+=amp*sin(phase+i*step)
 }
 let low=0,high=0,peak=.001;
 for(let i=0;i<pcm.length;i++){
  const t=i/sr;
  low+=.62*(Math.random()*2-1-low);high+=.17*(low-high);
  const noise=(low-high)*(1.55*exp(-t/.004)+.19*exp(-t/.049));
  pcm[i]=(pcm[i]+noise)*(1-exp(-t/.00068))*smooth((.57-t)/.032);
  peak=max(peak,abs(pcm[i]))
 }
 for(let i=0;i<pcm.length;i++)pcm[i]/=peak;
 return buffer
}
function prepareHarness(){
 harness=ac.createDynamicsCompressor();
 harness.threshold.value=-17;harness.knee.value=6;harness.ratio.value=5;
 harness.attack.value=.002;harness.release.value=.085;
 const trim=ac.createGain();trim.gain.value=.42;
 harness.connect(trim).connect(pan);
 bells=[1083,1257,1348,1511,1618,1792,1923].map(makeBell)
}
function jingle(now){
 // One loose group per half stride, with a different accent on the return.
 const beat=PI/7.72;
 const strength=randomBetween(.69,1)*(ringNo++%2?.74:1);
 nextRing=age+beat-(age%beat)+randomBetween(.006,.042);
 const hits=3+Math.floor(Math.random()*4);
 for(let i=0;i<hits;i++){
  const sample=bells[Math.floor(Math.random()*bells.length)];
  const when=now+.004+randomBetween(.002,.016)+i*randomBetween(.019,.046);
  const gain=strength*randomBetween(.095,.21)*exp(-i*.26);
  const tap=(start,amp)=>{
   const node=ac.createBufferSource(),g=ac.createGain();
   node.buffer=sample;node.playbackRate.value=randomBetween(.986,1.014);
   g.gain.value=amp;node.connect(g).connect(harness);node.start(start)
  };
  tap(when,gain);
  if(Math.random()<.57)tap(when+randomBetween(.012,.049),gain*randomBetween(.17,.48))
 }
}
function music(x,volume,speak){
 if(!ready||muted||ac.state!=='running'||document.hidden)return;
 const now=ac.currentTime;
 pan.pan.setTargetAtTime(max(-.92,min(.92,x)),now,.08);
 level.gain.setTargetAtTime(volume*.52,now,.08);
 if(age>=nextRing)jingle(now);
 if(voice&&(firstCall||voiceOn)&&!sounded&&speak){
  firstCall=false;
  sounded=true;const source=ac.createBufferSource();source.buffer=voice;source.connect(pan);source.start()
 }
}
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
 sounded=false;voiceOn=Math.random()<.54;nextRing=0;
 audioButton.hidden=paused||!supportsAudio;
 if(paused)silence();
 wake()
}
function frame(now){
 frameId=0;const dt=min(.08,max(0,(now-last)/1000));last=now;
 const dir=-1,portrait=wd<ht*.86;
 const duration=14.8;
 if(!paused){age+=dt;time+=dt;shock+=dt}
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);h.clearRect(0,0,wd,ht);
 if(time>=duration){
  if(ac)level.gain.setTargetAtTime(0,ac.currentTime,.12);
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
   const apex=max(portrait?min(ht*.246,top-29):scale*78+5,top*.57);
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
 const {hands,lamp}=coach(t,kick);pop();
 let previous=hands,trace=[at(-136,1,-29),at(-136,1,29)];
 for(let pair=0;pair<3;pair++){
  let bits=[],hitch=[];
  for(let n=0;n<2;n++){
   const id=pair*2+n,sign=n?1:-1;
   const p=t*(7.72+.115*sin(id*4.12))+[0,2.45,1.33,4.76,3.8,1.72][id];
   const bob=4.2*sin(p-.35)+1.85*sin(p*2)+1.9*sin(t*3+id);
   locate(-43+pair*142-sign*18+2.6*cos(p),sign*(38+pair*5),12+pair*2+bob-sign*6+kick*(6+pair*3),.062*sin(p+.7)+.035*kick,1-.026*(id%3));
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
 for(const b of [sphere,tube,cube,bead])b.draw();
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
 if(!paused)music((lx-wd/2)/(.55*wd),opacity*(covered?.26:.48+.5*near),progress>.34);
 if(!paused)wake()
}
for(const type of ['pointerdown','pointerup','keydown','click'])addEventListener(type,gesture,{capture:true});
audioButton.onclick=()=>{
 muted=!muted;
 audioButton.setAttribute('aria-pressed',String(!muted));
 audioButton.title=muted?'Zapnout zvuk':'Ztlumit zvuk';
 if(muted)silence();else activate()
};
$('flakes').addEventListener('click',()=>{
 if(!reduced.matches&&$('flakes').getAttribute('aria-pressed')==='false'){
  if(rest||time>11.8){restart();time=2.7}
  shock=0
 }
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&ac)level.gain.setTargetAtTime(0,ac.currentTime,.03);
 if(!document.hidden){last=performance.now();if(!rest)wake()}
});
addEventListener('resize',()=>{size();if(!rest)wake()});
reduced.addEventListener('change',()=>{restart();activate()});
size();restart();activate()
})();
