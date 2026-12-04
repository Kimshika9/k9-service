'use client';

import {useEffect, useRef} from 'react';

// Tune these three values. DISK_COLOR is RGB with channels from 0 to 1.
const DISK_COLOR = [0.47, 0.15, 1.0] as const;
const ROTATION_SPEED = 0.68;
const GLOW_STRENGTH = 1.1;

const vertex = `
attribute vec2 aPosition;
void main(){gl_Position=vec4(aPosition,0.,1.);}
`;

// A cheap screen-space approximation: one inclined direct disk plus two
// counter-images with matching radial plasma coordinates, not a GR ray trace.
const fragment = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uSize;
uniform float uTime,uGlow,uQuality;
uniform vec3 uViolet;
const float H=.237;
const float TAU=6.2831853;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float gauss(float x){return exp(-x*x);}
vec3 plasma(float rho,float a,float lens){
 float band=smoothstep(.254,.29,rho)*(1.-smoothstep(.71,.94,rho));
 // Periodic coordinates prevent a seam at pi; Kepler-like radial shear.
 float spin=uTime*pow(.42/max(rho,.25),1.5);
 float phase=a-spin-rho*3.6;
 vec2 n=vec2(cos(phase),sin(phase));
 float body=noise(n*5.1+vec2(rho*19.,-rho*11.));
 float fiber=noise(n*10.5+vec2(rho*83.,rho*59.));
 float sheets=.5+.5*sin(rho*124.+body*3.8+sin(phase*3.)*1.7);
 float knot=pow(max(0.,.55+.45*cos(phase*3.+rho*9.)),6.);
 float heat=exp(-max(0.,rho-.27)*4.5);
 vec3 hot=vec3(1.,.90,.98);
 vec3 ember=mix(uViolet,vec3(1.,.39,.16),.89);
 vec3 tint=mix(uViolet,ember,.89*gauss((rho-.418)/.133));
 tint=mix(tint,hot,gauss((rho-.306)/.057)*.88);
 float beam=pow(.74+.33*cos(a+.32),2.3);
 float flow=.28+body*.72+fiber*.42+sheets*.24+knot*.52;
 return tint*band*flow*(.48+heat*.89)*beam*lens;
}
void main(){
 vec2 p=(2.*gl_FragCoord.xy-uSize)/min(uSize.x,uSize.y);
 p+=vec2(.014*sin(uTime*.18),.009*cos(uTime*.15));
 float c=.975,s=-.222; vec2 d=mat2(c,s,-s,c)*p;
 float r=length(d),a=atan(d.y,d.x);
 if(r<H){gl_FragColor=vec4(0.,0.,0.,1.);return;}
 float f=d.y/.292; // cos(73 degrees)
 float rr=length(vec2(d.x,f)),aa=atan(f,d.x);
 vec3 col=plasma(rr,aa,1.0)*smoothstep(0.,.017,r-H);
 float pole=sin(a),b=abs(pole);
 // Lens each far-side disk face into an arch reaching over and under the shadow.
 float branch=step(0.,d.y);
 float arcCenter=H+mix(.15,.24,branch)*pow(b,.67)+.030;
 float arcWidth=.030+mix(.064,.091,branch)*pow(b,.72);
 float j=(r-arcCenter)/arcWidth;
 float ar=.51+j*.26;
 float arch=gauss(j*.81)*smoothstep(.05,.64,b);
 float lensedAzimuth=atan(pole*(branch>.5?1.2:-1.5),cos(a))+.14;
 col+=plasma(ar,lensedAzimuth,mix(.77,1.17,branch))*arch;
 // The sharper inner secondary image folds back onto the photon ring.
 float echo=gauss((r-H-.009-.037*b)/(.006+.010*b))*b;
 col+=plasma(.342+(r-H)*1.7,lensedAzimuth+.6,.73)*echo;
 float ring=gauss((r-H-.0045)/mix(.006,.0038,uQuality));
 float rim=(.39+.61*pow(.5+.5*cos(a+.6),2.))*ring;
 col+=vec3(.91,.72,1.)*rim*.73;
 float diskAir=gauss((rr-.57)/.33)*gauss(d.y/.28);
 col+=uViolet*uGlow*(.17*diskAir+.26*gauss((r-H)/.09)+.18*gauss(j*.39)*b);
 // Back-project a sparse star lattice so it shears as it approaches the shadow.
 vec2 bent=d*(1.-.039/max(r*r,.075));
 vec2 grid=bent*22., cell=floor(grid);
 vec2 st=vec2(hash(cell+11.),hash(cell+31.))*.65+.17;
 float sparkle=1.-smoothstep(.013,.047,length(fract(grid)-st));
 col+=vec3(.62,.71,1.)*sparkle*step(.89,hash(cell+6.))*.29*smoothstep(.31,.49,r);
 col*=1.+.052*sin(uTime*1.5)+.023*sin(uTime*2.3);
 col*=1.-smoothstep(.78,1.02,length(p*vec2(.94,.89)));
 vec3 lit=1.-exp(-col*1.42);
 float alpha=clamp(max(max(lit.r,lit.g),lit.b),0.,.99);
 // Premultiplied values let the purple card stay visible through the bloom.
 gl_FragColor=vec4(lit,alpha);
}
`;

type Scene = {resize:(w:number,h:number)=>void; draw:(t:number)=>void; dispose:()=>void;};
type Spark = {phase:number;radius:number;pace:number;size:number};
const tilt = -.224;
const squash = .292;
const circle = Math.PI*2;
const violet = DISK_COLOR.map(x=>Math.round(255*x)).join(',');

function makeWebGL(canvas:HTMLCanvasElement, low:boolean):Scene|null {
 const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
 if(!gl)return null;
 let p:WebGLProgram|null=null,b:WebGLBuffer|null=null;
 const shaders:WebGLShader[]=[];
 function compile(kind:number,source:string){
  const shader=gl!.createShader(kind);
  if(!shader)throw Error('shader');
  shaders.push(shader);
  gl!.shaderSource(shader,source);gl!.compileShader(shader);
  if(!gl!.getShaderParameter(shader,gl!.COMPILE_STATUS))throw Error(gl!.getShaderInfoLog(shader)||'compile');
  return shader;
 }
 try {
  p=gl.createProgram();b=gl.createBuffer();
  if(!p||!b)throw Error('program');
  gl.attachShader(p,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fragment));
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'link');
  for(const sh of shaders)gl.deleteShader(sh);
  shaders.length=0;
  gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,b);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(p,'aPosition');
  gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  const size=gl.getUniformLocation(p,'uSize'),time=gl.getUniformLocation(p,'uTime');
  gl.uniform3f(gl.getUniformLocation(p,'uViolet'),...DISK_COLOR);
  gl.uniform1f(gl.getUniformLocation(p,'uGlow'),GLOW_STRENGTH);
  gl.uniform1f(gl.getUniformLocation(p,'uQuality'),low?0:1);
  return {
   resize(w,h){gl.viewport(0,0,w,h);gl.uniform2f(size,w,h);},
   draw(t){gl.uniform1f(time,t);gl.drawArrays(gl.TRIANGLES,0,3);},
   dispose(){gl.deleteBuffer(b);gl.deleteProgram(p);}
  };
 }catch{
  for(const sh of shaders)gl.deleteShader(sh);
  gl.deleteBuffer(b);gl.deleteProgram(p);
  return null;
 }
}

// Canvas fallback pre-renders the direct and bent images once per resize;
// only a few short plasma trail paths and sparks change each frame.
function makeFallback(canvas:HTMLCanvasElement,low:boolean):Scene|null {
 const ctx=canvas.getContext('2d',{alpha:true});
 if(!ctx)return null;
 const texture=document.createElement('canvas'), ink=texture.getContext('2d');
 if(!ink)return null;
 let R=1,cx=0,cy=0;
 function path(q:CanvasRenderingContext2D,fn:(a:number)=>[number,number],start:number,end:number,steps:number){
  q.beginPath();for(let i=0;i<=steps;i++){const [x,y]=fn(start+(end-start)*i/steps);if(i===0)q.moveTo(x,y);else q.lineTo(x,y);}
  q.stroke();
 }
 function ellipse(rad:number,a:number):[number,number]{return [Math.cos(a)*rad*R,Math.sin(a)*rad*R*squash];}
 function lens(rad:number,a:number):[number,number]{
  const v=Math.sin(a);
  const r=(.265+Math.pow(Math.abs(v),.67)*(v<0?.24:.15)+rad*(.03+.08*Math.abs(v)))*R;
  return [Math.cos(a)*r,v*r];
 }
 const hole=(q:CanvasRenderingContext2D)=>{q.globalCompositeOperation='source-over';q.beginPath();q.arc(0,0,R*.237,0,circle);q.fillStyle='#000';q.fill();};
 return {
  resize(w,h){
   texture.width=w;texture.height=h;cx=w/2;cy=h/2;R=Math.min(w,h)*.5;
   ink.save();ink.translate(cx,cy);ink.rotate(tilt);
   const glow=ink.createRadialGradient(0,0,R*.15,0,0,R*.82);
   glow.addColorStop(0,`rgba(${violet},${Math.min(.45,GLOW_STRENGTH*.36)})`);
   glow.addColorStop(1,`rgba(${violet},0)`);
   ink.fillStyle=glow;ink.fillRect(-R,-R,2*R,2*R);
   ink.globalCompositeOperation='lighter';
   for(let i=1;i<=32;i++){
    const a=i*2.399, distance=.48+((i*.191)%1)*.52;
    ink.fillStyle=i%3===0?'rgba(209,200,255,.35)':'rgba(172,164,238,.18)';
    ink.beginPath();ink.arc(Math.cos(a)*distance*R,Math.sin(a)*distance*R,
     Math.max(.45,R*(i%7===0?.008:.0036)),0,circle);ink.fill();
   }
   for(let k=0;k<19;k++){
    const t=k/18,rad=.29+t*.57;
    ink.strokeStyle=t<.17?`rgba(255,222,250,${.29-t*.4})`:t<.44?'rgba(255,115,86,.17)':`rgba(${violet},${.25*(1-t)+.05})`;
    ink.lineWidth=Math.max(.7,R*.027);
    path(ink,a=>ellipse(rad,a),0,circle,96);
    path(ink,a=>lens(t*2-1,a),.28,Math.PI-.28,66);
    path(ink,a=>lens(t*2-1,a),Math.PI+.23,circle-.23,66);
   }
   hole(ink);ink.strokeStyle='rgba(239,209,255,.8)';ink.lineWidth=Math.max(1,R*.008);
   ink.beginPath();ink.arc(0,0,R*.243,0,circle);ink.stroke();ink.restore();
  },
  draw(t){
   ctx.clearRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(texture,0,0);
   ctx.save();ctx.translate(cx,cy);ctx.rotate(tilt);
   ctx.lineCap='round';ctx.globalCompositeOperation='lighter';
   for(let i=0;i<(low?7:13);i++){
    const rad=.30+(i*.197%1)*.54;
    const a=i*2.399+t*Math.pow(.42/rad,1.5);
    ctx.lineWidth=Math.max(.65,R*.013);ctx.strokeStyle=i%3===0?'rgba(255,179,150,.48)':`rgba(${violet},.47)`;
    path(ctx,x=>ellipse(rad,x),a,a+.46,12);
    if(i%2===0)path(ctx,x=>lens(rad-.45,x),a,a+.30,9);
   }
   hole(ctx);
   ctx.strokeStyle='rgba(239,209,255,.74)';ctx.lineWidth=Math.max(1,R*.008);
   ctx.beginPath();ctx.arc(0,0,R*.243,0,circle);ctx.stroke();ctx.restore();
  },
  dispose(){texture.width=1;texture.height=1;}
 };
}

export default function Ton618Hero(){
 const root=useRef<HTMLDivElement>(null), render=useRef<HTMLCanvasElement>(null);
 const fallback=useRef<HTMLCanvasElement>(null), sparksLayer=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const box=root.current,gpu=render.current,cpu=fallback.current,fx=sparksLayer.current;
  if(!box||!gpu||!cpu||!fx)return;
  const hero=box.parentElement;
  const copy=hero?.querySelector<HTMLElement>('.boost-hero-copy');
  if(!hero||!copy)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const memory=(navigator as Navigator&{deviceMemory?:number}).deviceMemory??8;
  let low=(navigator.hardwareConcurrency||8)<=4||memory<=4;
  let engine=makeWebGL(gpu,low), isGL=!!engine;
  if(!engine)engine=makeFallback(cpu,low);
  if(!engine)return;
  const sparkle=fx.getContext('2d',{alpha:true});
  const sparks:Spark[]=Array.from({length:30},(_,i)=>({
   phase:i*2.399,radius:.54+(i*.263%1)*.38,pace:.053+(i*.119%1)*.055,size:.64+(i*.417%1)*.86
  }));
  let frame=0,last=0,time=0,w=1,h=1,visible=true,active=true,samples=0,slow=0;
  gpu.hidden=!isGL;cpu.hidden=isGL;
  function drawSparks(t:number){
   if(!sparkle)return;
   const q=sparkle, radius=Math.min(w,h)*.5;
   q.clearRect(0,0,w,h);q.save();q.translate(w/2,h/2);q.rotate(tilt);
   q.globalCompositeOperation='lighter';
   for(let i=0;i<(low?12:26);i++){
    const k=sparks[i],life=(i*.381+t*k.pace)%1;
    const rad=k.radius*(1-life)+.25*life;
    const angle=k.phase+t*(.41+k.pace*4.8)+life*2.4;
    const x=Math.cos(angle)*rad,y=Math.sin(angle)*rad*squash;
    if(Math.hypot(x,y)<.259||Math.hypot(x,y)>.94)continue;
    q.globalAlpha=Math.min(1,life*8,(1-life)*5)*(.33+.44*(.5+.5*Math.cos(angle)));
    q.fillStyle=i%3===0?'#ffd0a5':'#dcc2ff';q.beginPath();
    q.arc(x*radius,y*radius,Math.max(.66,k.size*w/380),0,circle);q.fill();
   }
   q.restore();
  }
  function paint(){engine?.draw(time);drawSparks(time);}
  function layout(){
   if(!box||!hero||!copy||!gpu||!cpu||!fx)return;
   const bounds=hero.getBoundingClientRect();
   if(bounds.width<5||bounds.height<5)return;
   const elements=Array.from(copy.children).map(el=>el.getBoundingClientRect()).filter(r=>r.height>0);
   if(!elements.length)return;
   // Measure occupied text, not the full-width copy block. In narrow viewports,
   // reserve the existing upper-right breathing room rather than moving the copy.
   const ranges=Array.from(copy.children).map(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    return range.getBoundingClientRect();
   }).filter(r=>r.width>0&&r.height>0);
   const rightEdge=Math.max(...(ranges.length?ranges:elements).map(r=>r.right))-bounds.left;
   const firstTop=Math.min(...elements.map(r=>r.top))-bounds.top;
   const rightPad=Math.max(8,bounds.width*.024);
   const beside=bounds.width-rightPad-rightEdge-10;
   const main=beside>=Math.min(155,bounds.width*.32);
   const upper=Math.min(firstTop-9,bounds.width*.44);
   const action=ranges.at(-1);
   const intro=elements.at(-2);
   const lower=action&&intro?Math.min(bounds.height-(intro.bottom-bounds.top)-15,
    bounds.right-rightPad-action.right-16,bounds.width*.46):0;
   const bottomRight=!main&&lower>upper;
   const size=Math.max(0,Math.floor(main?Math.min(590,beside,bounds.height*.97):Math.max(upper,lower)));
   box.style.visibility=size>=24?'visible':'hidden';
   const centerY=main?bounds.height*.50:bottomRight?bounds.height-size*.5-9:Math.max(size*.5+3,firstTop-size*.5-6);
   box.style.width=size+'px';box.style.height=size+'px';
   box.style.right=(main?rightPad+Math.max(0,(beside-size)*.35):rightPad+5)+'px';
   box.style.top=Math.round(centerY-size*.5)+'px';
   const ratio=low?.68:Math.min(devicePixelRatio||1,1.25);
   w=h=Math.max(1,Math.min(low?350:620,Math.round(size*ratio)));
   for(const c of [gpu,cpu,fx]){if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;}
   engine?.resize(w,h);paint();
  }
  function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;}
  function tick(now:number){
   frame=0;if(!active||document.hidden||!visible)return;
   const dt=last?now-last:0, minimum=reduced.matches?95:low?30:16;
   if(!last||dt>=minimum){
    if(!reduced.matches&&!low&&dt>0){
     samples++;if(dt>25)slow++;
     if(samples===60){ if(slow>28){low=true;layout();} samples=0;slow=0; }
    }
    time+=Math.min(dt,75)*.001*ROTATION_SPEED*(reduced.matches?.12:1);
    last=now;paint();
   }
   frame=requestAnimationFrame(tick);
  }
  function resume(){if(active&&!frame&&!document.hidden&&visible)frame=requestAnimationFrame(tick);}
  function visibility(){if(document.hidden)stop();else resume();}
  function motion(){stop();paint();resume();}
  function lost(event:Event){
   event.preventDefault();
   if(!isGL||!cpu||!gpu)return;
   const next=makeFallback(cpu,true);if(!next)return;
   engine?.dispose();engine=next;isGL=false;low=true;gpu.hidden=true;cpu.hidden=false;layout();
  }
  const resize=new ResizeObserver(layout);resize.observe(hero);resize.observe(copy);
  const mutations=new MutationObserver(layout);mutations.observe(copy,{subtree:true,characterData:true,childList:true});
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)resume();else stop();});
  observer.observe(hero);
  document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',motion);
  gpu.addEventListener('webglcontextlost',lost);
  void document.fonts?.ready.then(()=>{if(active)layout();});
  layout();resume();
  return ()=>{active=false;stop();resize.disconnect();mutations.disconnect();observer.disconnect();
   document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',motion);
   gpu.removeEventListener('webglcontextlost',lost);engine?.dispose();
  };
 },[]);
 return <div ref={root} className="boost-ton618-graphic" aria-hidden="true" style={{position:'absolute',zIndex:0,visibility:'hidden',pointerEvents:'none',overflow:'hidden',contain:'strict'}}>
  <canvas ref={render} style={{position:'absolute',inset:0,width:'100%',height:'100%'}}/>
  <canvas ref={fallback} hidden style={{position:'absolute',inset:0,width:'100%',height:'100%'}}/>
  <canvas ref={sparksLayer} style={{position:'absolute',inset:0,width:'100%',height:'100%'}}/>
 </div>;
}
