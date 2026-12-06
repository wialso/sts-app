/* Penampil 3D body inverter (ringan, WebGL1, tanpa pustaka luar). STS Surabaya. v2 */
(function(){
'use strict';
const COL0={0:[.894,.898,.875],1:[.915,.918,.898],2:[.66,.675,.69],3:[.73,.745,.755],4:[.85,.855,.84],5:[.23,.24,.25],6:[.16,.17,.18]};

async function decode(b64){
  const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  const ds=new DecompressionStream('gzip');
  const buf=await new Response(new Blob([bin]).stream().pipeThrough(ds)).arrayBuffer();
  const h=new Uint32Array(buf,0,2),nV=h[0],nF=h[1];let o=8;
  const P=new Int16Array(buf,o,nV*3);o+=nV*6;
  const G=new Uint8Array(buf,o,nV);o+=nV+(nV%2);
  const I=new Uint16Array(buf,o,nF*3);o+=nF*6;
  const A=buf.byteLength>=o+nV?new Uint8Array(buf,o,nV):null;
  return {nV,nF,P,G,I,A};
}

/* normal halus dengan sudut patah: vertex dipisah bila beda arah > ~25 derajat */
function build(m){
  const {nV,nF,P,G,I,A}=m,px=i=>P[i]/10,py=i=>P[nV+i]/10,pz=i=>P[2*nV+i]/10;
  const fn=new Float32Array(nF*3);
  for(let f=0;f<nF;f++){const a=I[f*3],b=I[f*3+1],c=I[f*3+2];
    const ux=px(b)-px(a),uy=py(b)-py(a),uz=pz(b)-pz(a),vx=px(c)-px(a),vy=py(c)-py(a),vz=pz(c)-pz(a);
    fn[f*3]=uy*vz-uz*vy;fn[f*3+1]=uz*vx-ux*vz;fn[f*3+2]=ux*vy-uy*vx;}
  const adj=Array.from({length:nV},()=>[]);
  for(let f=0;f<nF;f++)for(let k=0;k<3;k++)adj[I[f*3+k]].push(f);
  const pos=[],nor=[],grp=[],aov=[],idx=new Uint32Array(nF*3),COS=.9;
  for(let v=0;v<nV;v++){
    const gs=[];
    for(const f of adj[v]){
      const L=Math.hypot(fn[f*3],fn[f*3+1],fn[f*3+2])||1,nx=fn[f*3]/L,ny=fn[f*3+1]/L,nz=fn[f*3+2]/L;
      let g=gs.find(g=>g.x*nx+g.y*ny+g.z*nz>COS);
      if(!g){g={x:nx,y:ny,z:nz,sx:0,sy:0,sz:0,fs:[]};gs.push(g);}
      g.sx+=fn[f*3];g.sy+=fn[f*3+1];g.sz+=fn[f*3+2];g.fs.push(f);
    }
    for(const g of gs){const id=pos.length/3,L=Math.hypot(g.sx,g.sy,g.sz)||1;
      pos.push(px(v),py(v),pz(v));nor.push(g.sx/L,g.sy/L,g.sz/L);grp.push(G[v]);aov.push(A?A[v]/255:1);
      for(const f of g.fs)for(let k=0;k<3;k++)if(I[f*3+k]===v)idx[f*3+k]=id;}
  }
  return {pos:new Float32Array(pos),nor:new Float32Array(nor),grp:new Float32Array(grp),ao:new Float32Array(aov),idx,n:nF*3,big:pos.length/3>65535};
}

/* 7 segmen: bit a b c d e f g */
const SEG={'0':'abcdef','1':'bc','2':'abdeg','3':'abcdg','4':'bcfg','5':'acdfg','6':'acdefg','7':'abc','8':'abcdefg','9':'abcdfg',
 A:'abcefg',B:'cdefg',C:'adef',D:'bcdeg',E:'adefg',F:'aefg',G:'acdef',H:'bcefg',I:'ef',J:'bcde',K:'cefg',L:'def',M:'abcef',N:'ceg',O:'abcdef',P:'abefg',
 Q:'abcfg',R:'eg',S:'acdfg',T:'defg',U:'bcdef',V:'cde',W:'bcdef',X:'bcefg',Y:'bcdfg',Z:'abdeg',c:'deg',o:'cdeg',u:'cde',h:'cefg','-':'g','_':'d',' ':''};
function seg7(g,x,y,w,h,ch,on,off,dp,dpOn){
  // x,y = kiri bawah (mm, y ke atas); miring sedikit seperti LED asli
  const t=Math.max(.4,w*.14),sk=w*.12,s=SEG[ch]!=null?SEG[ch]:SEG[String(ch).toUpperCase()]||'';
  const P=(u,v)=>[x+u*w+v*sk/h,y+v];
  const bar=(x0,y0,x1,y1)=>{const a=P(x0,y0),b=P(x1,y1),dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,nx=-dy/L*t/2,ny=dx/L*t/2,ex=dx/L*t*.5,ey=dy/L*t*.5;
    g.beginPath();g.moveTo(a[0]+ex*.3,a[1]+ey*.3);g.lineTo(a[0]+ex+nx,a[1]+ey+ny);g.lineTo(b[0]-ex+nx,b[1]-ey+ny);g.lineTo(b[0]-ex*.3,b[1]-ey*.3);g.lineTo(b[0]-ex-nx,b[1]-ey-ny);g.lineTo(a[0]+ex-nx,a[1]+ey-ny);g.closePath();g.fill();};
  const segs={a:[.12,h,.88,h],b:[.92,h,.92,h/2],c:[.92,h/2,.92,0],d:[.12,0,.88,0],e:[.08,h/2,.08,0],f:[.08,h,.08,h/2],g:[.12,h/2,.88,h/2]};
  for(const k in segs){const q=segs[k],lit=s.includes(k);if(!lit&&off==='rgba(0,0,0,0)')continue;g.fillStyle=lit?on:off;bar(q[0],q[1],q[2],q[3]);}
  if(dp&&(dpOn||off!=='rgba(0,0,0,0)')){g.fillStyle=dpOn?on:off;g.beginPath();g.arc(x+w*1.12,y+t*.5,t*.55,0,7);g.fill();}
}
/* tampilkan 4 sel; cells = [{c,dp,hide}] */
function seg4(g,x,y,w,h,gap,cells,on,off){for(let i=0;i<4;i++){const c=cells[i]||{c:' '};seg7(g,x+i*(w+gap),y,w,h,c.hide?' ':c.c,on,off,true,!!c.dp&&!c.hide);}}

const loadImg=src=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src;});
/* tekstur tempel diproyeksikan dari depan; satuan mm */
async function decal(spec){
  const R=spec.rect||{x:-75,y:142,w:150,h:284},PPM=spec.ppm||7;
  const c=document.createElement('canvas');c.width=Math.round(R.w*PPM);c.height=Math.round(R.h*PPM);
  const g=c.getContext('2d');g.scale(PPM,PPM);g.translate(-R.x,R.y);g.scale(1,-1);
  try{await Promise.race([Promise.all(['700 10px "IBM Plex Sans"','600 10px "IBM Plex Sans"','10px VT323'].map(f=>document.fonts.load(f))),new Promise(r=>setTimeout(r,2500))]);}catch(e){}
  let ls=null,sw=null;
  if(spec.paths){ls=new Path2D(spec.paths.ls);sw=new Path2D(spec.paths.sw);}
  else if(spec.logo)try{const t=await (await fetch(spec.logo)).text();const d=new DOMParser().parseFromString(t,'image/svg+xml');
    ls=new Path2D(d.getElementById('logo-ls').getAttribute('d'));sw=new Path2D(d.getElementById('panah-merah').getAttribute('d'));}catch(e){}
  if(spec.image){const im=await loadImg(spec.image);if(im){g.save();g.translate(R.x,R.y);g.scale(1,-1);g.drawImage(im,0,0,R.w,R.h);g.restore();}}
  drawItems(g,spec.items||[],{ls,sw});
  return c;
}
function drawItems(g,items,L){
  const txt=(s,x,y,h,col,rot,wt,al,ff)=>{g.save();g.translate(x,y);g.rotate((rot||0)*Math.PI/180);g.scale(1,-1);
    g.font=(wt||700)+' '+h+'px '+(ff||'"IBM Plex Sans",Arial,sans-serif');g.fillStyle=col||'#2b2e31';g.textAlign=al||'center';g.textBaseline='middle';g.fillText(s,0,0);g.restore();};
  const logo=(x,y,w,col)=>{if(!L||!L.ls)return;g.save();g.translate(x,y);g.scale(1,-1);const s=w/485;g.scale(s,s);g.translate(-305,-479);g.fillStyle=col;g.fill(L.ls);g.fill(L.sw);g.restore();};
  const rr=(x,y,w,h,r)=>{g.beginPath();g.roundRect?g.roundRect(x,y,w,h,r||0):g.rect(x,y,w,h);};
  for(const it of items){
    if(it.t==='rect'){g.fillStyle=it.c;rr(it.x,it.y,it.w,it.h,it.r);g.fill();if(it.s){g.strokeStyle=it.s;g.lineWidth=it.lw||.4;g.stroke();}}
    else if(it.t==='text')txt(it.s,it.x,it.y,it.h,it.c,it.r,it.wt,it.al,it.ff);
    else if(it.t==='logo')logo(it.x,it.y,it.w,it.c);
    else if(it.t==='lcdtop'){g.save();g.translate(it.x,it.y);g.scale(1,-1);g.font=it.h+'px '+it.ff;g.fillStyle=it.c;g.textBaseline='middle';g.textAlign='left';
      let x=0;for(const [t,b] of it.parts){const w=g.measureText(t).width;if(b){g.fillRect(x-.25,-it.h*.42,w+.5,it.h*.84);g.fillStyle=it.bg;g.fillText(t,x,0);g.fillStyle=it.c;}else g.fillText(t,x,0);x+=w;}g.restore();}
    else if(it.t==='seg4')seg4(g,it.x,it.y,it.w,it.h,it.gap,it.cells,it.on,it.off);
    else if(it.t==='dpad'){const r=it.r;const gr=g.createRadialGradient(it.x-r*.3,it.y+r*.3,1,it.x,it.y,r);gr.addColorStop(0,'#eef0f2');gr.addColorStop(1,'#9ea3a8');
      g.fillStyle=gr;g.beginPath();g.arc(it.x,it.y,r,0,7);g.fill();g.strokeStyle='#7d8287';g.lineWidth=.35;g.beginPath();g.arc(it.x,it.y,r*.42,0,7);g.stroke();
      for(const a of[45,135,225,315]){const ca=Math.cos(a*Math.PI/180),sa=Math.sin(a*Math.PI/180);g.beginPath();g.moveTo(it.x+ca*r*.42,it.y+sa*r*.42);g.lineTo(it.x+ca*r*.95,it.y+sa*r*.95);g.stroke();}}
    else if(it.t==='dot'){g.fillStyle=it.c;g.beginPath();g.arc(it.x,it.y,it.r,0,7);g.fill();}
    else if(it.t==='arc'){g.strokeStyle=it.c;g.lineWidth=it.lw;g.beginPath();g.arc(it.x,it.y,it.r,it.a0,it.a1,it.ccw);g.stroke();}
    else if(it.t==='key'){g.fillStyle=it.bg||'#1f2023';rr(it.x-it.w/2,it.y-it.h/2,it.w,it.h,1.2);g.fill();g.strokeStyle=it.bc||'#6b6e72';g.lineWidth=it.lw||.55;rr(it.x-it.w/2+.4,it.y-it.h/2+.4,it.w-.8,it.h-.8,1);g.stroke();
      if(it.icon==='up'||it.icon==='down'){const s=it.icon==='up'?1:-1;g.strokeStyle=it.fc||'#8d9095';g.lineWidth=.6;g.lineCap='round';g.lineJoin='round';g.beginPath();g.moveTo(it.x-2,it.y-s*1);g.lineTo(it.x,it.y+s*1.1);g.lineTo(it.x+2,it.y-s*1);g.stroke();}
      else if(it.l2){txt(it.s,it.x,it.y+1.1,it.fh||1.9,it.fc,0,600);g.fillStyle=it.fc;g.fillRect(it.x-2.6,it.y-.08,5.2,.16);txt(it.l2,it.x,it.y-1.1,it.fh||1.9,it.fc,0,600);}
      else txt(it.s,it.x,it.y,it.fh||2.2,it.fc,0,600);}
    else if(it.t==='qr'){let r=7;const n=21,s=it.w/n;g.fillStyle=it.c||'#2f3234';const f=(a,b)=>a>=0&&a<7&&b>=0&&b<7;
      for(let i=0;i<n;i++)for(let j=0;j<n;j++){r=(r*1103515245+12345)&0x7fffffff;const fin=f(i,j)||f(i-14,j)||f(i,j-14);let on;
        if(fin){const a=f(i,j)?[i,j]:f(i-14,j)?[i-14,j]:[i,j-14];on=Math.max(Math.abs(a[0]-3),Math.abs(a[1]-3))!==2}else on=(r>>8)%2===0;
        if(on)g.fillRect(it.x+i*s,it.y-j*s-s,s+.03,s+.03);}}
    else if(it.t==='warn'){const cx=it.x,cy=it.y,h=it.h||4;g.strokeStyle='#2f3234';g.lineWidth=.35;g.lineJoin='round';g.beginPath();g.moveTo(cx,cy+h/2);g.lineTo(cx+h*.58,cy-h/2);g.lineTo(cx-h*.58,cy-h/2);g.closePath();g.stroke();
      g.fillStyle='#2f3234';g.fillRect(cx-.2,cy-.6,.4,1.6);g.fillRect(cx-.2,cy-1.3,.4,.4);
      g.fillStyle='#3a3d3f';g.fillRect(it.tx,cy+1.6,it.tw*.8,.9);g.fillStyle='#6d7174';for(let i=0;i<it.n;i++)g.fillRect(it.tx,cy+.3-i*1.3,it.tw*(i%2?.86:1),.5);}
  }
}

const VS=`attribute vec3 p;attribute vec3 n;attribute float gi;attribute float ao;uniform mat4 M,PV;uniform vec4 K;varying vec3 vn,vw,mn;varying float vg,va;
void main(){vec3 q=p;vec3 m=n;if(abs(gi-K.w)<.5){float c=cos(K.z),s=sin(K.z);vec2 d=q.xy-K.xy;q.xy=K.xy+vec2(c*d.x-s*d.y,s*d.x+c*d.y);m.xy=vec2(c*n.x-s*n.y,s*n.x+c*n.y);}
vec4 w=M*vec4(q,1.);vw=q;mn=m;vn=mat3(M)*m;vg=gi;va=ao;gl_Position=PV*w;}`;
const FS=`precision mediump float;varying vec3 vn,vw,mn;varying float vg,va;uniform sampler2D D,Y,SD;uniform vec4 RS;uniform float SX;uniform vec3 SP[7];uniform vec3 C[7];uniform vec3 L;uniform vec4 R,RY;uniform vec2 Z,NZ;uniform float KG;
void main(){vec3 n=normalize(vn);vec3 o=normalize(mn);if(!gl_FrontFacing){n=-n;o=-o;}int g=int(vg+.5);vec3 c=C[0];
for(int i=1;i<7;i++){if(i==g)c=C[i];}
vec2 uv=vec2((vw.x-R.x)/R.z,(R.y-vw.y)/R.w);
if(abs(vg-KG)>.5&&vw.z>Z.x&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){vec4 d=texture2D(D,uv);c=mix(c,d.rgb,d.a*smoothstep(NZ.x,NZ.y,abs(o.z)));}
if(RS.z>0.&&o.x>.7&&vw.x>SX){vec2 u3=vec2((RS.x-vw.z)/RS.z,(RS.y-vw.y)/RS.w);if(u3.x>0.&&u3.x<1.&&u3.y>0.&&u3.y<1.){vec4 d=texture2D(SD,u3);c=mix(c,d.rgb,d.a);}}
float em=0.;
if(RY.z>0.&&vw.z>Z.y&&o.z>.7){vec2 u2=vec2((vw.x-RY.x)/RY.z,(RY.y-vw.y)/RY.w);if(u2.x>0.&&u2.x<1.&&u2.y>0.&&u2.y<1.){vec4 d=texture2D(Y,u2);c=mix(c,d.rgb,d.a);em=d.a*max(max(d.r-d.g,d.g-d.b),0.);}}
float df=max(dot(n,normalize(L)),0.);float hm=.5+.5*n.y;
vec3 h=normalize(normalize(L)+vec3(0.,0.,1.));float sp=pow(max(dot(n,h),0.),40.)*.18;
vec3 spc=vec3(.18,40.,0.);for(int i=0;i<7;i++){if(i==g)spc=SP[i];}
float a=mix(1.,va,.85);sp=pow(max(dot(n,h),0.),spc.y)*spc.x*a;
vec3 col=mix(c*(.34*a+.14*hm*a+.6*df*(.55+.45*a))+sp,c*1.05,clamp(em*1.6,0.,1.));gl_FragColor=vec4(col,1.);}`;

function m4mul(a,b){const r=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];r[i*4+j]=s;}return r;}
function persp(f,as,n,fa){const t=1/Math.tan(f/2);return new Float32Array([t/as,0,0,0,0,t,0,0,0,0,(fa+n)/(n-fa),-1,0,0,2*fa*n/(n-fa),0]);}
function rotY(a){const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]);}
function rotX(a){const c=Math.cos(a),s=Math.sin(a);return new Float32Array([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]);}
function tr(x,y,z){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]);}

async function mount(canvas,opt){
  const spec=opt.decal||{};
  const gl=canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:!!opt.keep});
  if(!gl||!window.DecompressionStream)throw new Error('no-webgl');
  const big=gl.getExtension('OES_element_index_uint');
  const m=build(await decode(opt.data));
  const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(x));return x;};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
  const at=(nm,arr,k)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);const l=gl.getAttribLocation(pr,nm);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,k,gl.FLOAT,false,0,0);};
  at('p',m.pos,3);at('n',m.nor,3);at('gi',m.grp,1);at('ao',m.ao,1);
  const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
  const useBig=m.big&&big;gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,useBig?m.idx:new Uint16Array(m.idx),gl.STATIC_DRAW);
  const mkTex=(unit,src)=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;};
  const dc=await decal(spec);mkTex(0,dc);
  const R=spec.rect||{x:-75,y:142,w:150,h:284};
  gl.uniform4f(gl.getUniformLocation(pr,'R'),R.x,R.y,R.w,R.h);
  const nz=spec.nz||[.15,.45];gl.uniform2f(gl.getUniformLocation(pr,'NZ'),nz[0],nz[1]);gl.uniform2f(gl.getUniformLocation(pr,'Z'),spec.zmin??20,spec.dyn?spec.dyn.zmin:1e9);
  // tekstur hidup (layar, LED) opsional
  let dyn=null,tY=null;const uRY=gl.getUniformLocation(pr,'RY');
  if(spec.dyn){const d=spec.dyn,pp=d.ppm||12;dyn=document.createElement('canvas');dyn.width=Math.round(d.w*pp);dyn.height=Math.round(d.h*pp);
    dyn.ctx=dyn.getContext('2d');dyn.pp=pp;tY=mkTex(1,dyn);gl.uniform4f(uRY,d.x,d.y,d.w,d.h);}
  else{mkTex(1,document.createElement('canvas'));gl.uniform4f(uRY,0,0,0,0);}
  const uRS=gl.getUniformLocation(pr,'RS');let simg=spec.side?await loadImg(spec.side.image):null;
  if(simg){mkTex(2,simg);const q=spec.side;gl.uniform4f(uRS,q.z,q.y,q.w,q.h);gl.uniform1f(gl.getUniformLocation(pr,'SX'),q.xmin);}else{mkTex(2,document.createElement('canvas'));gl.uniform4f(uRS,0,0,0,0);}
  gl.uniform1i(gl.getUniformLocation(pr,'D'),0);gl.uniform1i(gl.getUniformLocation(pr,'Y'),1);gl.uniform1i(gl.getUniformLocation(pr,'SD'),2);
  const SPd={0:[.18,40,0],1:[.18,40,0],2:[.18,40,0],3:[.18,40,0],4:[.18,40,0],5:[.18,40,0],6:[.18,40,0]},spv=Object.assign(SPd,spec.spec||{}),SPa=[];for(let i=0;i<7;i++)SPa.push(...spv[i]);gl.uniform3fv(gl.getUniformLocation(pr,'SP'),SPa);
  const colv=Object.assign({},COL0,spec.col||{});const C=[];for(let i=0;i<7;i++)C.push(...colv[i]);gl.uniform3fv(gl.getUniformLocation(pr,'C'),C);
  gl.uniform3f(gl.getUniformLocation(pr,'L'),-.45,.6,.75);
  const uK=gl.getUniformLocation(pr,'K'),kn=spec.knob||{x:0,y:0,g:-9};gl.uniform4f(uK,kn.x,kn.y,0,kn.g);gl.uniform1f(gl.getUniformLocation(pr,'KG'),kn.g);
  gl.enable(gl.DEPTH_TEST);
  const v={yaw:opt.yaw??-0.55,pit:opt.pit??0.2,dist:opt.dist??720,ty:opt.ty??0,tx:opt.tx??0,knob:0,c:opt.center||[0,0,0]};
  const lim=opt.lim||{yaw:1.75,p0:-.6,p1:.85};
  const uM=gl.getUniformLocation(pr,'M'),uPV=gl.getUniformLocation(pr,'PV');
  let req=0,M=null,PV=null;
  function draw(){req=0;const dpr=Math.min(window.devicePixelRatio||1,2),w=Math.round(canvas.clientWidth*dpr)||canvas.width,h=Math.round(canvas.clientHeight*dpr)||canvas.height;
    if(!opt.keep&&(canvas.width!==w||canvas.height!==h)){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    M=m4mul(m4mul(rotX(v.pit),rotY(v.yaw)),tr(-v.c[0],-v.c[1],-v.c[2]));
    PV=m4mul(persp(opt.fov||.42,canvas.width/canvas.height,20,3000),tr(v.tx,v.ty,-v.dist));
    gl.uniformMatrix4fv(uM,false,M);gl.uniformMatrix4fv(uPV,false,PV);gl.uniform4f(uK,kn.x,kn.y,v.knob,kn.g);
    gl.drawElements(gl.TRIANGLES,m.n,useBig?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,0);
    if(opt.onDraw)opt.onDraw(api);}
  const redraw=()=>{if(!req)req=requestAnimationFrame(draw);};
  /* titik model (mm) ke koordinat layar CSS */
  function project(x,y,z){if(!M)return [0,0,0];const p=[x,y,z,1],a=[0,0,0,0];
    for(let j=0;j<4;j++)a[j]=M[j]*p[0]+M[4+j]*p[1]+M[8+j]*p[2]+M[12+j];const b=[0,0,0,0];for(let j=0;j<4;j++)b[j]=PV[j]*a[0]+PV[4+j]*a[1]+PV[8+j]*a[2]+PV[12+j]*a[3];
    return [(b[0]/b[3]*.5+.5)*canvas.clientWidth,(.5-b[1]/b[3]*.5)*canvas.clientHeight,a[2]];}
  let drag=null;
  canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,t:e.pointerType};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
    v.yaw=Math.max(-lim.yaw,Math.min(lim.yaw,v.yaw+dx*.01));if(drag.t==='mouse'||opt.free)v.pit=Math.max(lim.p0,Math.min(lim.p1,v.pit+dy*.008));redraw();if(opt.onView)opt.onView();});
  const up=()=>drag=null;canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
  window.addEventListener('resize',redraw);
  const api={view:v,draw,redraw,project,canvas,
    reset(){v.yaw=opt.yaw??-.55;v.pit=opt.pit??.2;redraw();},
    /* gambar ulang tekstur hidup: fn(ctx) dengan koordinat mm, y ke atas */
    dyn(fn){if(!dyn)return;const g=dyn.ctx,d=spec.dyn;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,dyn.width,dyn.height);g.scale(dyn.pp,dyn.pp);g.translate(-d.x,d.y);g.scale(1,-1);fn(g,drawItems);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tY);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,dyn);redraw();}};
  draw();
  return api;
}

/* tata letak label iS7 (mm, tampak depan, pusat body) */
const LCDF='"VT323",ui-monospace,monospace',PX='#1c2a0c';
const IS7={logo:'img/ls_electric.svg',items:[
  {t:'rect',x:-33,y:47,w:66,h:36,r:2.5,c:'#cfd2cc'},
  {t:'rect',x:-29.2,y:50.35,w:58.4,h:28.2,r:.6,c:'#b9d65a'},
  {t:'lcdtop',x:-28.6,y:76.7,h:3,c:PX,bg:'#b9d65a',ff:LCDF,parts:[['MON T/K '],['N',1],[' STP']]},
  {t:'text',s:'0.00Hz',x:28.6,y:76.7,h:3,c:PX,wt:400,al:'right',ff:LCDF},
  {t:'rect',x:-29.2,y:74.8,w:58.4,h:.35,c:PX},
  {t:'rect',x:-28.6,y:67.6,w:.9,h:5,c:PX},
  {t:'text',s:'0.00',x:20.5,y:70.1,h:9,c:PX,wt:400,al:'right',ff:LCDF},
  {t:'text',s:'Hz',x:21.6,y:69.1,h:3.6,c:PX,wt:400,al:'left',ff:LCDF},
  {t:'text',s:'0.0',x:20.5,y:62.6,h:7,c:PX,wt:400,al:'right',ff:LCDF},
  {t:'text',s:'A',x:22.2,y:61.8,h:3.6,c:PX,wt:400,al:'left',ff:LCDF},
  {t:'text',s:'0',x:20.5,y:55.9,h:7,c:PX,wt:400,al:'right',ff:LCDF},
  {t:'text',s:'V',x:22.2,y:55.1,h:3.6,c:PX,wt:400,al:'left',ff:LCDF},
  {t:'text',s:'D I G I T A L    L O A D E R',x:0,y:48.6,h:1.7,c:'#3d4145',wt:600},
  {t:'logo',x:0,y:85.4,w:9.5,c:'#45494d'},
  {t:'dpad',x:0,y:16.8,r:11.4},
  {t:'text',s:'ESC',x:-21,y:27.1,h:2.5,r:-24.3},
  {t:'text',s:'PROG',x:21,y:28.1,h:2.1,r:24.3},{t:'text',s:'/ENT',x:21.4,y:25.8,h:2.1,r:24.3},
  {t:'text',s:'MODE',x:-20.7,y:9.5,h:2.3,r:12.8},
  {t:'text',s:'MULTI',x:20.7,y:9.5,h:2.3,r:-12.8},
  {t:'text',s:'REV',x:-21.3,y:-9.7,h:2.6,r:-9.9,c:'#c8322b'},
  {t:'text',s:'FWD',x:21.3,y:-9.7,h:2.6,r:9.9,c:'#1f8a4c'},
  {t:'text',s:'STOP',x:0,y:-9.4,h:2.4},{t:'text',s:'/RESET',x:0,y:-12,h:2.2},
  {t:'rect',x:-9.5,y:-44.2,w:19,h:8,r:.8,c:'#4a4f55'},
  {t:'text',s:'iS7',x:0,y:-40.2,h:6,c:'#ffffff',wt:600},
  {t:'rect',x:-9.5,y:-48,w:19,h:1.8,c:'#c8322b'},
  {t:'logo',x:0,y:-113,w:18,c:'#45494d'}
]};

/* M100 frame B (0,4-0,75 kW): bentuk dari CAD, cetakan dari foto unit 0008M100 (mm, pusat body, y ke atas) */
const M100K={x0:-31,x1:31,y0:12.2,y1:58.2,
  dig:{x:-12.2,y:43.6,w:4.3,h:7.3,gap:2.7},
  keys:{run:[-20.75,31.75],up:[-7.65,31.75],stop:[5.45,31.75],mode:[-20.75,20.2],down:[-7.65,20.2],ent:[5.45,20.2]},ks:9.3,
  led:{set:[-15.4,50.6],run:[-15.4,45.1],fwd:[15.6,50.6],rev:[15.6,45.1]},knob:[20,25.8],zk:57.3,zv:65.5};
const SEGON='#ff4636',SEGOFF='rgba(0,0,0,0)',SEGGH='#2d2826';
const B8=[{c:'8',dp:1},{c:'8',dp:1},{c:'8',dp:1},{c:'8',dp:1}];
function m100Items(opt){const K=M100K,o=opt||{},it=[];
  if(o.ghost)it.push({t:'seg4',...K.dig,cells:B8,on:SEGGH,off:SEGOFF});
  if(o.display)it.push({t:'seg4',...K.dig,cells:o.display,on:SEGON,off:SEGOFF});
  const ld=o.leds||{};for(const k in K.led)if(ld[k])it.push({t:'dot',x:K.led[k][0],y:K.led[k][1],r:.6,c:SEGON});
  return it;}
const M100X=[];
/* nomor versi aset: ganti setiap update supaya browser tidak memakai file lama */
const AV='?v=20261204c';
function m100Spec(base){return {image:base+'m100-front.webp'+AV,logo:base+'ls_electric.svg'+AV,
  side:{image:base+'m100-label.webp'+AV,z:-22,y:-8,w:27.6,h:57.6,xmin:40},
  rect:{x:-42.6,y:71.6,w:85.2,h:153.2},ppm:16,zmin:50,nz:[.7,.9],knob:{x:20,y:25.8,g:2},
  col:{0:[.985,.97,.93],1:[.11,.112,.12],2:[.985,.975,.945],6:[.36,.36,.35],5:[.16,.165,.17]},spec:{0:[.06,16,0],1:[.35,70,0],2:[.1,24,0]},
  items:[...m100Items({ghost:1}),{t:'logo',x:1.3,y:-73.3,w:10.2,c:'#34373a'}]}}
const M100=m100Spec('img/');

window.Body3D={mount,decals:{is7:IS7,m100:M100},seg4,M100K,M100X,m100Items,m100Spec,drawItems};
})();
