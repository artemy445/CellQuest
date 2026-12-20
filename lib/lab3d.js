// CellQuest · first-person white lab at night (three.js, low-poly, soft light)
import * as T from './three.module.min.js';
import {Reflector} from './Reflector.js';

const RX=9,RZ=7,CH=3.4,EYE=1.6;
// places where notes and locks can sit: [x,y,z, facing yaw, kind]
export const SPOTS={
 whiteboard:[-3,1.55,6.88,Math.PI,'wall'], pinboard:[3.2,1.5,6.88,Math.PI,'wall'],
 bookshelf:[-7.4,1.02,6.45,0,'flat'], sink:[6.6,.93,6.35,0,'flat'],
 freezer:[8.66,1.45,-.6,-Math.PI/2,'wall'], eastshelf:[8.86,1.5,-4.3,-Math.PI/2,'wall'],
 westsill:[-8.72,.93,-2.2,0,'flat'],
 islandL:[-1.2,.96,-.55,0,'flat'], islandR:[1.15,.96,-.5,0,'flat'],
 desk:[-7.4,.78,3.05,0,'flat'], bioreactor:[7.3,.93,3.1,0,'flat'],
 rowBL:[-4.4,.93,-3.05,0,'flat'], rowBR:[4.6,.93,-3.05,0,'flat'],
 rowCL:[-4.4,.93,-5.65,0,'flat'], rowCR:[4.4,.93,-5.65,0,'flat'],
 // lock posts
 k_extract:[-1.85,.96,.62,0,'lock'], k_gel:[1.85,.96,.62,0,'lock'], k_pc:[-6.75,1.0,2.5,Math.PI/2,'lock'], k_bio:[6.75,1.0,2.5,-Math.PI/2,'lock'],
 k_scope:[-6.2,.93,-2.72,0,'lock'], k_seq:[6.2,.93,-2.72,0,'lock'], k_book:[-6.2,.93,-5.32,0,'lock'], k_order:[6.2,.93,-5.32,0,'lock'], k_door:[1.45,1.35,-6.86,0,'lock']
};
export const ZONEPOS=[[-1.6,0],[1.6,0],[-7.6,2.5],[7.6,2.5],[-6,-3.2],[6,-3.2],[-6,-5.8],[6,-5.8]];

export function start(opt){
 const host=opt.container,coarse=matchMedia('(pointer:coarse)').matches;
 const R=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});R.setPixelRatio(Math.min(devicePixelRatio,coarse?1.5:1.75));
 R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.05;R.outputColorSpace=T.SRGBColorSpace;host.appendChild(R.domElement);R.domElement.className='lab3d';
 const S=new T.Scene();S.background=new T.Color('#0b1230');S.fog=new T.Fog('#0b1230',14,60);
 const cam=new T.PerspectiveCamera(70,1,.05,120);cam.position.set(0,EYE,5.6);S.add(cam);
 let yaw=0,pitch=-.05;
 const mats={},M=(c,o={})=>mats[c+JSON.stringify(o)]||(mats[c+JSON.stringify(o)]=new T.MeshStandardMaterial({color:c,roughness:.75,metalness:0,flatShading:true,...o}));
 const boxes=[],solid=(x0,x1,z0,z1)=>boxes.push([x0,x1,z0,z1]);
 const box=(w,h,d,mat,x,y,z,par=S)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);par.add(m);return m};
 const cyl=(rt,rb,h,mat,x,y,z,seg=10,par=S)=>{const m=new T.Mesh(new T.CylinderGeometry(rt,rb,h,seg),mat);m.position.set(x,y,z);par.add(m);return m};
 const WHITE=M('#eeebe4'),WALL=M('#e6e2d8',{roughness:.9}),TOP=M('#d8d3c7',{roughness:.45}),GREY=M('#9aa0a8',{roughness:.5,metalness:.2}),DARK=M('#3a3f48',{roughness:.6}),STEEL=M('#c3c7cc',{roughness:.3,metalness:.6}),LEAF=M('#3f7a45',{side:T.DoubleSide}),LEAF2=M('#5c9a4c',{side:T.DoubleSide});
 const glass=new T.MeshStandardMaterial({color:'#9fc3e8',transparent:true,opacity:.12,roughness:.05,metalness:0,depthWrite:false});

 // ---------- canvas textures for screens and displays ----------
 const texOf=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;return t};
 const plotTex=(bg,col)=>texOf(128,80,(g,w,h)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.strokeStyle='rgba(255,255,255,.15)';for(let i=0;i<w;i+=16){g.beginPath();g.moveTo(i,0);g.lineTo(i,h);g.stroke()}g.lineWidth=3;col.forEach((c,k)=>{g.strokeStyle=c;g.beginPath();for(let x=0;x<w;x+=4){const y=h/2+Math.sin(x/12+k*2)*h*.22+Math.sin(x/5+k)*4;x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke()})});
 const digTex=(txt,col)=>texOf(96,40,(g,w,h)=>{g.fillStyle='#0b1410';g.fillRect(0,0,w,h);g.fillStyle=col;g.font='bold 28px monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,w/2,h/2+1)});
 const screens=[];// [mesh, zone] — screens switch on with their zone
 const screen=(w,h,tex,x,y,z,ry,zone,alwaysOn=false)=>{const mat=new T.MeshStandardMaterial({color:'#000',emissive:'#fff',emissiveMap:tex,emissiveIntensity:alwaysOn?1:.06,roughness:.3});const m=new T.Mesh(new T.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.y=ry;S.add(m);screens.push([m,zone,alwaysOn]);return m};
 const monitor=(x,y,z,ry,tex,zone,on)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;S.add(g);box(.62,.4,.05,DARK,0,.32,0,g);box(.06,.14,.06,DARK,0,.06,0,g);box(.24,.02,.16,DARK,0,0,0,g);const sc=screen(.56,.34,tex,0,0,0,0,zone,on);g.add(sc);sc.position.set(0,.32,.03);return g};

 // ---------- room ----------
 const floorGeo=new T.PlaneGeometry(RX*2,RZ*2);
 const refl=new Reflector(floorGeo,{clipBias:.003,textureWidth:Math.min(1024,innerWidth),textureHeight:Math.min(1024,innerHeight),color:'#8a8a8a'});refl.rotation.x=-Math.PI/2;S.add(refl);
 const tileTex=texOf(128,128,(g,w,h)=>{g.fillStyle='#e9e6df';g.fillRect(0,0,w,h);g.fillStyle='#cfcac0';g.fillRect(0,0,w,2);g.fillRect(0,0,2,h);for(let i=0;i<300;i++){g.fillStyle=`rgba(0,0,0,${Math.random()*.03})`;g.fillRect(Math.random()*w,Math.random()*h,2,2)}});
 tileTex.wrapS=tileTex.wrapT=T.RepeatWrapping;tileTex.repeat.set(RX*2/1.2,RZ*2/1.2);tileTex.magFilter=T.LinearFilter;
 const tiles=new T.Mesh(floorGeo,new T.MeshStandardMaterial({map:tileTex,roughness:.35,transparent:true,opacity:.8}));tiles.rotation.x=-Math.PI/2;tiles.position.y=.002;S.add(tiles);
 const ceil=new T.Mesh(new T.PlaneGeometry(RX*2,RZ*2),M('#d9d6ce',{roughness:1}));ceil.rotation.x=Math.PI/2;ceil.position.y=CH;S.add(ceil);
 for(let x=-6;x<=6;x+=3)box(.25,.25,RZ*2,M('#d2cec5'),x,CH-.12,0);
 const wall=(x0,x1,y0,y1,z0,z1)=>box(x1-x0,y1-y0,z1-z0,WALL,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2);
 const T2=.2;
 // back wall (north, z=-RZ): two window bands and the exit door
 wall(-RX,-7.2,0,CH,-RZ-T2,-RZ);wall(7.2,RX,0,CH,-RZ-T2,-RZ);wall(-2,-1,0,CH,-RZ-T2,-RZ);wall(1,2,0,CH,-RZ-T2,-RZ);
 for(const [a,b] of [[-7.2,-2],[2,7.2]]){wall(a,b,0,1,-RZ-T2,-RZ);wall(a,b,2.7,CH,-RZ-T2,-RZ);for(let x=a+1.3;x<b-.2;x+=1.3)box(.08,1.7,.12,M('#cfd3d6',{metalness:.3}),x,1.85,-RZ-.1);box(b-a,1.7,.02,glass,(a+b)/2,1.85,-RZ-.1)}
 wall(-1,1,2.35,CH,-RZ-T2,-RZ);
 // west wall (x=-RX): long windows onto the forest
 wall(-RX-T2,-RX,0,CH,4.8,RZ);wall(-RX-T2,-RX,0,CH,-RZ,-4.8);wall(-RX-T2,-RX,0,.9,-4.8,4.8);wall(-RX-T2,-RX,2.75,CH,-4.8,4.8);
 for(let z=-4.8;z<=4.81;z+=1.6)box(.12,1.85,.08,M('#cfd3d6',{metalness:.3}),-RX-.1,1.83,z);box(.02,1.85,9.6,glass,-RX-.1,1.83,0);
 box(.3,.05,9.6,TOP,-RX+.12,.92,0);
 // east and south walls
 wall(RX,RX+T2,0,CH,-RZ,RZ);wall(-RX,RX,0,CH,RZ,RZ+T2);
 box(1.2,2.2,.06,M('#b9c2c9',{metalness:.3,roughness:.4}),-6.5,1.1,RZ-.03);// the locked entrance
 solid(-RX-1,-RX+.2,-RZ,RZ);solid(RX-.05,RX+1,-RZ,RZ);solid(-RX,RX,RZ-.05,RZ+1);solid(-RX,-1,-RZ-1,-RZ+.05);solid(1,RX,-RZ-1,-RZ+.05);
 const doorBlock=[-1,1,-RZ-1,-RZ+.05];boxes.push(doorBlock);
 // exit door: two sliding glass leaves + green sign
 const leafL=box(1,2.3,.06,new T.MeshStandardMaterial({color:'#bcd8e6',transparent:true,opacity:.35,roughness:.1}),-.5,1.15,-RZ-.1),leafR=leafL.clone();leafR.position.x=.5;S.add(leafR);
 box(1,.06,.08,STEEL,-.5,2.3,-RZ-.08);box(1,.06,.08,STEEL,.5,2.3,-RZ-.08);
 const exitSign=box(.6,.22,.05,new T.MeshStandardMaterial({color:'#0c3',emissive:'#1f6',emissiveIntensity:1.4}),0,2.62,-RZ+.03);
 const exitLight=new T.PointLight('#3f9',1.2,4,2);exitLight.position.set(0,2.4,-RZ+.4);S.add(exitLight);

 // ---------- outside: forest at ground level, moon, path from the door ----------
 const ground=new T.Mesh(new T.PlaneGeometry(200,200),M('#16261b',{roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.03;S.add(ground);
 const path=new T.Mesh(new T.PlaneGeometry(1.6,40),M('#3a3a2e',{roughness:1}));path.rotation.x=-Math.PI/2;path.position.set(0,-.02,-RZ-20.3);S.add(path);
 const trunkM=M('#3b2c22'),crowns=[M('#1f4a2b'),M('#24553a'),M('#2c5e34'),M('#1a3d27')];
 const tree=(x,z,s)=>{cyl(.12*s,.18*s,2.2*s,trunkM,x,1.1*s,z,6);for(let k=0;k<3;k++){const c=new T.Mesh(new T.ConeGeometry((1.5-k*.35)*s,(1.8-k*.2)*s,7),crowns[(k+Math.abs(x*7+z|0))%4]);c.position.set(x,(2.2+k*1.05)*s,z);c.rotation.y=x+z;S.add(c)}};
 let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let i=0;i<170;i++){const side=rnd();let x,z;if(side<.55){x=(rnd()-.5)*70;z=-RZ-3-rnd()*35;if(Math.abs(x)<1.8&&z>-RZ-12)continue}else{x=-RX-3-rnd()*30;z=(rnd()-.5)*60}tree(x,z,.8+rnd()*.9)}
 for(let i=0;i<60;i++){const x=(rnd()-.5)*40,z=-RZ-1.5-rnd()*12;if(Math.abs(x)<1.2)continue;const b=new T.Mesh(new T.IcosahedronGeometry(.3+rnd()*.4,0),crowns[i%4]);b.position.set(x,.2,z);S.add(b)}
 const moon=new T.Mesh(new T.SphereGeometry(2.2,16,12),new T.MeshBasicMaterial({color:'#fff6dc'}));moon.position.set(-38,26,-62);S.add(moon);
 const stars=new T.BufferGeometry(),sp=[];for(let i=0;i<400;i++){const a=rnd()*Math.PI*2,e=.15+rnd()*1.2;sp.push(Math.cos(a)*90*Math.cos(e),Math.sin(e)*90,Math.sin(a)*90*Math.cos(e)-20)}stars.setAttribute('position',new T.Float32BufferAttribute(sp,3));S.add(new T.Points(stars,new T.PointsMaterial({color:'#cfe0ff',size:.25,sizeAttenuation:true,fog:false})));

 // ---------- night light ----------
 const hemi=new T.HemisphereLight('#6b80c0','#454a66',.9);S.add(hemi);
 const moonL=new T.DirectionalLight('#9db4ff',.9);moonL.position.set(-30,22,-40);S.add(moonL);
 const head=new T.SpotLight('#ffe9c4',6,9,.5,.6,1.6);head.position.set(0,0,0);cam.add(head);head.target.position.set(0,-.2,-1);cam.add(head.target);

 // ---------- furniture ----------
 const bench=(x0,x1,z0,z1,h=.9)=>{const w=x1-x0,d=z1-z0;box(w-.06,h-.08,d-.06,WHITE,(x0+x1)/2,(h-.08)/2+.04,(z0+z1)/2);box(w+.04,.05,d+.04,TOP,(x0+x1)/2,h-.02,(z0+z1)/2);box(w-.1,.06,d-.1,M('#b9b4a8'),(x0+x1)/2,.03,(z0+z1)/2);
  const n=Math.max(1,Math.round(w/.6));for(let i=0;i<n;i++){const cx=x0+(i+.5)*w/n;for(const zz of [z0-.005,z1+.005])box(.2,.02,.02,GREY,cx,h-.2,zz)}solid(x0,x1,z0,z1)};
 const shelfUp=(x0,x1,z,h=1.55)=>{box(x1-x0,.03,.28,TOP,(x0+x1)/2,h,z);for(const x of [x0+.05,x1-.05])box(.03,.6,.03,STEEL,x,h-.3+.3,z)};
 const bottles=(x0,x1,y,z)=>{const cols=['#d9a441','#6b8fd6','#7ac287','#d06a7a','#c9c4b8','#9a7ad0'];for(let x=x0;x<x1;x+=.16+rnd()*.1){const c=cols[(rnd()*cols.length)|0],h=.07+rnd()*.08;cyl(.03,.034,h,new T.MeshStandardMaterial({color:c,roughness:.2,transparent:true,opacity:.8}),x,y+h/2,z,8);cyl(.02,.02,.04,DARK,x,y+h+.02,z,6)}};
 const pcr=(x,z,zone,ry=0)=>{const g=new T.Group();g.position.set(x,.9,z);g.rotation.y=ry;S.add(g);box(.42,.24,.36,M('#dfe3e6',{roughness:.4}),0,.12,0,g);box(.4,.06,.3,M('#b8c0c8'),0,.27,-.02,g);const d=screen(.16,.07,digTex('95.0','#7dff9a'),0,.16,.181,0,zone);g.add(d);d.position.set(.08,.16,.181)};
 const rack=(x,z)=>{box(.36,.06,.14,M('#e0e0e0'),x,.93,z);const cs=['#ffd36a','#6aa8ff','#ff7a7a','#7dd69a'];for(let i=0;i<6;i++)cyl(.018,.014,.12,new T.MeshStandardMaterial({color:cs[i%4],transparent:true,opacity:.75,roughness:.2}),x-.15+i*.06,1.0,z,6)};
 const scope=(x,z)=>{const g=new T.Group();g.position.set(x,.9,z);S.add(g);box(.24,.04,.3,DARK,0,.02,0,g);box(.06,.36,.06,DARK,0,.2,.1,g);const tb=cyl(.035,.04,.26,GREY,0,.36,-.02,8,g);tb.rotation.x=.5;cyl(.07,.07,.05,DARK,0,.2,-.04,10,g)};

 // island (zones 0 and 1)
 bench(-2.6,2.6,-1,1);shelfUp(-2.4,2.4,0,1.6);bottles(-2.2,2.2,1.615,0);
 pcr(-2.1,.25,0);pcr(-1.5,.25,0,.2);rack(-.8,.4);rack(-.9,-.5);
 box(.5,.12,.3,new T.MeshStandardMaterial({color:'#4a7bd8',transparent:true,opacity:.55,emissive:'#3a6bd8',emissiveIntensity:.25,roughness:.1}),.8,.97,.3);
 monitor(1.9,.9,-.35,0,plotTex('#0b1a2e',['#6af','#fd6']),1,false);
 // west desk with the PC (zone 2)
 box(1.6,.05,.8,TOP,-7.7,.76,2.6);for(const [x,z] of [[-8.45,2.25],[-8.45,2.95],[-6.95,2.25],[-6.95,2.95]])box(.05,.74,.05,STEEL,x,.37,z);solid(-8.5,-6.9,2.2,3.0);
 monitor(-7.9,.78,2.7,Math.PI/2,texOf(128,80,(g,w,h)=>{g.fillStyle='#0d1424';g.fillRect(0,0,w,h);g.fillStyle='#6f8';g.font='9px monospace';['$ qc reads.fq','  ok 98.1%','$ assemble','  ERROR: step','  order lost','$ _'].forEach((l,i)=>g.fillText(l,6,14+i*12))}),2,true);
 box(.4,.02,.14,DARK,-7.4,.79,2.6);const chair=new T.Group();chair.position.set(-6.6,0,2.6);S.add(chair);box(.45,.06,.45,DARK,0,.48,0,chair);box(.06,.5,.45,DARK,.22,.75,0,chair);cyl(.03,.03,.45,STEEL,0,.24,0,6,chair);
 // east bioreactor (zone 3)
 bench(6.9,8.6,1.6,3.4);const bio=cyl(.32,.32,.8,new T.MeshStandardMaterial({color:'#bfe3ff',transparent:true,opacity:.25,roughness:.05}),7.9,1.32,2.5,16);
 const liquid=cyl(.29,.29,.5,new T.MeshStandardMaterial({color:'#6bc47a',emissive:'#3a8a4a',emissiveIntensity:.15,transparent:true,opacity:.7}),7.9,1.17,2.5,16);
 cyl(.34,.34,.06,STEEL,7.9,1.74,2.5,16);box(.35,.4,.3,M('#dfe3e6'),7.4,1.1,3.05);screen(.2,.08,digTex('37.0','#7dff9a'),7.4,1.18,3.205,0,3);
 // row B (zones 4,5)
 bench(-8.6,-3.5,-3.6,-2.8);bench(3.5,8.6,-3.6,-2.8);shelfUp(-8.4,-3.7,-3.4,1.6);shelfUp(3.7,8.4,-3.4,1.6);bottles(-8.2,-4,1.615,-3.4);bottles(4,8.2,1.615,-3.4);
 scope(-7.6,-3.2);scope(-5.2,-3.2);monitor(-4.2,.9,-3.35,0,plotTex('#130f22',['#c8f','#8ff']),4,false);
 box(.8,.5,.55,M('#e8eaec',{roughness:.4}),5.2,1.15,-3.2);for(let i=0;i<4;i++)screen(.06,.03,digTex('●','#6af'),4.95+i*.12,1.3,-2.92,0,5);monitor(7.6,.9,-3.35,0,plotTex('#0b1a12',['#ff6a6a','#6aa8ff','#ffd36a','#5fd38a']),5,false);
 // row C (zones 6,7)
 bench(-8.6,-3.5,-6.2,-5.4);bench(3.5,8.6,-6.2,-5.4);
 for(const x of [-8,-7.3]){box(.6,.55,.5,M('#e4e6e8'),x,1.18,-5.8);screen(.18,.07,digTex('37.0','#ffb56a'),x,1.32,-5.545,0,6)}
 const book=box(.3,.03,.22,M('#7a4a2a'),-4.9,.93,-5.6);
 pcr(4.3,-5.8,7);pcr(4.9,-5.8,7,-.1);box(.7,.3,.45,STEEL,7.3,1.05,-5.8);screen(.16,.07,digTex('56','#7dff9a'),7.3,1.12,-5.57,0,7);
 // east wall freezers and shelves, south props
 for(const z of [-1.4,-.6,.2]){box(.7,1.95,.75,M('#f0f1f2',{roughness:.4}),8.62,.98,z);screen(.14,.06,digTex('-80','#ff6a6a'),8.26,1.7,z,-Math.PI/2,-1,true)}solid(8.2,RX,-1.8,.6);
 for(const y of [1.2,1.7])box(.3,.03,1.8,TOP,8.84,y,-4.3);bottles2();function bottles2(){for(let z=-5.1;z<-3.5;z+=.22){const h=.1+rnd()*.12;cyl(.04,.04,h,new T.MeshStandardMaterial({color:['#d9a441','#7ac287','#6b8fd6'][(rnd()*3)|0],transparent:true,opacity:.8}),8.82,1.215+h/2,z,8)}}
 box(1.6,1.9,.4,M('#c9b8a0'),-7.4,.95,6.55);for(const y of [.5,1.02,1.5])box(1.5,.03,.36,M('#a8977f'),-7.4,y,6.5);for(let i=0;i<14;i++){const c=['#7a4a2a','#2a4a7a','#7a2a3a','#2a6a4a'][i%4];box(.06,.3+rnd()*.06,.24,M(c),-8.05+i*.07+(i>7?.25:0),1.2,6.52)}solid(-8.3,-6.5,6.3,RZ);
 bench(5.8,7.6,6.2,6.9);box(.5,.05,.35,STEEL,6.6,.94,6.5);cyl(.02,.02,.3,STEEL,6.6,1.08,6.75,6);
 box(2.4,1.2,.03,M('#ffffff',{roughness:.3}),-3,1.6,RZ-.02);box(1.4,1,.03,M('#b98a5a'),3.2,1.5,RZ-.02);

 // ivy and lianas
 const liana=(pts)=>{const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));S.add(new T.Mesh(new T.TubeGeometry(curve,24,.018,5),M('#2f5a32')));for(let i=0;i<26;i++){const p=curve.getPoint(i/26),l=new T.Mesh(new T.PlaneGeometry(.12,.08),i%2?LEAF:LEAF2);l.position.copy(p).add(new T.Vector3((rnd()-.5)*.08,0,(rnd()-.5)*.08));l.rotation.set(rnd()*3,rnd()*3,rnd()*3);S.add(l)}};
 liana([[-8.8,CH,-4.6],[-8.7,2.6,-4.3],[-8.75,1.7,-4.5],[-8.7,1.1,-4.2]]);liana([[-8.8,CH,3.5],[-8.6,2.9,3.2],[-8.7,2.2,3.5]]);liana([[-3,CH,-6.8],[-2.8,2.7,-6.7],[-2.5,2.2,-6.8]]);liana([[2.6,CH,-6.8],[2.4,2.5,-6.7],[2.7,1.9,-6.8],[2.5,1.4,-6.75]]);liana([[-1.5,CH,-1.2],[-1.3,2.8,-1],[-1.5,2.4,-.8]]);liana([[8.8,CH,5],[8.7,2.6,4.6],[8.8,2,4.9]]);
 const ivy=(x,y,z,ry,n)=>{for(let i=0;i<n;i++){const l=new T.Mesh(new T.PlaneGeometry(.14,.1),i%3?LEAF:LEAF2);l.position.set(x+(ry?0:(rnd()-.5)*1.2),y+(rnd()-.5)*1.1,z+(ry?(rnd()-.5)*1.2:0));l.rotation.y=ry;l.rotation.z=rnd()*3;S.add(l)}};
 ivy(-8.98,2.9,-5.6,Math.PI/2,60);ivy(-7.6,2.95,-6.97,0,60);ivy(7.8,3,-6.97,0,50);ivy(8.97,2.8,5.8,-Math.PI/2,40);

 // ---------- zone lights (warm pendants), off at night ----------
 const zl=ZONEPOS.map(([x,z],i)=>{const g=new T.Group();g.position.set(x,CH,z);S.add(g);cyl(.008,.008,.7,DARK,0,-.35,0,4,g);const shade=new T.Mesh(new T.ConeGeometry(.28,.22,12,1,true),M('#2d3138',{side:T.DoubleSide}));shade.position.y=-.8;g.add(shade);
  const bulb=new T.Mesh(new T.SphereGeometry(.07,8,6),new T.MeshStandardMaterial({color:'#554',emissive:'#ffd59a',emissiveIntensity:0}));bulb.position.y=-.86;g.add(bulb);
  const L=new T.PointLight('#ffd7a3',0,9,1.6);L.position.set(x,2.5,z);S.add(L);return {L,bulb,on:0,v:0,t0:0}});
 const fill=new T.AmbientLight('#fff2dc',0);S.add(fill);

 // ---------- fireflies ----------
 const FN=90,fp=new Float32Array(FN*3),fc=new Float32Array(FN*3),fph=[];for(let i=0;i<FN;i++){const inside=i<14;fp.set(inside?[(rnd()-.5)*16,.6+rnd()*2,(rnd()-.5)*12]:[(rnd()-.5)*30-(rnd()<.4?14:0),.3+rnd()*2.5,-RZ-1-rnd()*14],i*3);fph.push([rnd()*6,.3+rnd()*.7,rnd()*6])}
 const fg=new T.BufferGeometry();fg.setAttribute('position',new T.BufferAttribute(fp,3));fg.setAttribute('color',new T.BufferAttribute(fc,3));
 const fly=new T.Points(fg,new T.PointsMaterial({size:.07,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));S.add(fly);

 // ---------- notes and locks ----------
 const items=[];// {id,type,mesh,glow,pos,data}
 const noteMat=new T.MeshStandardMaterial({color:'#fffaf0',emissive:'#ffe9a8',emissiveIntensity:.5,roughness:.8,side:T.DoubleSide});
 const readMat=new T.MeshStandardMaterial({color:'#f2efe6',emissive:'#000',roughness:.8,side:T.DoubleSide});
 const addNote=n=>{const [x,y,z,ry,kind]=SPOTS[n.spot],g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;S.add(g);
  const p=new T.Mesh(new T.PlaneGeometry(.24,.32),n.read?readMat:noteMat.clone());if(kind==='flat'){p.rotation.x=-Math.PI/2;p.position.y=.008;p.rotation.z=(rnd()-.5)*.5}g.add(p);
  const lines=new T.Mesh(new T.PlaneGeometry(.17,.2),new T.MeshBasicMaterial({map:texOf(32,48,(c,w,h)=>{c.fillStyle='#fff0';c.clearRect(0,0,w,h);c.fillStyle='#8a8170';for(let i=0;i<8;i++)c.fillRect(2,4+i*5,w-4-(i%3)*6,1.4)}),transparent:true}));lines.position.copy(p.position);lines.rotation.copy(p.rotation);if(kind==='flat')lines.position.y+=.002;else lines.position.z+=.002;g.add(lines);
  const L=new T.PointLight('#ffe2a0',n.read?0:.7,1.6,2);L.position.set(0,kind==='flat'?.25:0,kind==='flat'?0:.25);g.add(L);
  items.push({id:n.id,type:'note',mesh:p,glow:L,g,label:n.label,read:n.read})};
 const addLock=k=>{const [x,y,z,ry]=SPOTS[k.spot],g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;S.add(g);
  box(.2,.26,.06,M('#2a2e36',{roughness:.4}),0,.15,0,g);const led=new T.Mesh(new T.BoxGeometry(.05,.05,.02),new T.MeshStandardMaterial({color:'#000',emissive:k.done?'#4f9':'#f44',emissiveIntensity:2}));led.position.set(0,.24,.035);g.add(led);
  for(let i=0;i<9;i++){const b=box(.04,.03,.02,M('#8a92a0'),-.05+(i%3)*.05,.1+Math.floor(i/3)*.045-.03,.035,g)}
  const L=new T.PointLight(k.done?'#5f9':'#f66',.5,1.2,2);L.position.set(0,.25,.2);g.add(L);const hit=new T.Mesh(new T.BoxGeometry(.6,.6,.4),new T.MeshBasicMaterial({visible:false}));hit.position.y=.15;g.add(hit);
  items.push({id:k.id,type:'lock',mesh:hit,led,glow:L,g,label:k.label,done:k.done})};
 opt.notes.forEach(addNote);opt.locks.forEach(addLock);

 // ---------- controls ----------
 const keys={};let locked=false,paused=false,target=null,last=performance.now(),t=0,doorOpen=0,doorT=0,exited=false;
 const ray=new T.Raycaster();ray.far=2.6;
 const KM={KeyW:'f',KeyZ:'f',ArrowUp:'f',KeyS:'b',ArrowDown:'b',KeyA:'l',KeyQ:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r',ShiftLeft:'run',ShiftRight:'run'};
 const kd=e=>{if(paused)return;if(e.target.closest&&e.target.closest('input,textarea,select'))return;const k=KM[e.code];if(k){keys[k]=1;e.preventDefault()}else if(e.code==='KeyE'||e.code==='Enter'||e.code==='Space'){if(target){e.preventDefault();use()}}else if(e.code==='Tab'||e.code==='KeyN'){e.preventDefault();opt.onNotebook&&opt.onNotebook()}};
 const ku=e=>{const k=KM[e.code];if(k)keys[k]=0};
 addEventListener('keydown',kd);addEventListener('keyup',ku);
 const cv=R.domElement;
 const reqLock=()=>{if(!coarse&&!paused)try{const p=cv.requestPointerLock();p&&p.catch&&p.catch(()=>{})}catch(e){}};
 cv.addEventListener('click',()=>{if(paused)return;if(!locked&&!coarse)reqLock();else if(target)use()});
 document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===cv;opt.onLockChange&&opt.onLockChange(locked)});
 document.addEventListener('mousemove',e=>{if(!locked||paused)return;yaw-=e.movementX*.0022;pitch=Math.max(-1.35,Math.min(1.35,pitch-e.movementY*.0022))});
 // touch: drag to look, buttons to walk, tap to use
 let tid=null,tx=0,ty=0,tmoved=0;
 cv.addEventListener('touchstart',e=>{const tt=e.changedTouches[0];tid=tt.identifier;tx=tt.clientX;ty=tt.clientY;tmoved=0},{passive:true});
 cv.addEventListener('touchmove',e=>{for(const tt of e.changedTouches)if(tt.identifier===tid){const dx=tt.clientX-tx,dy=tt.clientY-ty;tmoved+=Math.abs(dx)+Math.abs(dy);yaw-=dx*.005;pitch=Math.max(-1.3,Math.min(1.3,pitch-dy*.005));tx=tt.clientX;ty=tt.clientY}},{passive:true});
 cv.addEventListener('touchend',e=>{for(const tt of e.changedTouches)if(tt.identifier===tid){if(tmoved<8&&target)use();tid=null}});
 const use=()=>{if(!target||paused)return;const it=target;if(it.type==='note')opt.onRead(it.id);else opt.onLock(it.id)};

 const collide=(x,z)=>{const r=.3;for(const [a,b,c,d] of boxes)if(x>a-r&&x<b+r&&z>c-r&&z<d+r)return true;return false};
 const fwd=new T.Vector3(),rgt=new T.Vector3(),tmp=new T.Vector3();

 function resize(){const w=host.clientWidth||innerWidth,h=host.clientHeight||innerHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();refl.getRenderTarget().setSize(Math.min(1024,w),Math.min(1024,h))}
 addEventListener('resize',resize);resize();

 function frame(now){raf=requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;t+=dt;
  // move
  if(!paused){const sp=(keys.run?4.6:2.6)*dt;fwd.set(-Math.sin(yaw),0,-Math.cos(yaw));rgt.set(-fwd.z,0,fwd.x);tmp.set(0,0,0);if(keys.f)tmp.add(fwd);if(keys.b)tmp.sub(fwd);if(keys.r)tmp.add(rgt);if(keys.l)tmp.sub(rgt);
   if(tmp.lengthSq()){tmp.normalize().multiplyScalar(sp);const nx=cam.position.x+tmp.x,nz=cam.position.z+tmp.z;if(!collide(nx,cam.position.z))cam.position.x=nx;if(!collide(cam.position.x,nz))cam.position.z=nz;cam.position.y=EYE+Math.sin(t*9)*.025}
   if(!exited&&doorOpen&&cam.position.z<-RZ-.5){exited=true;opt.onExit&&opt.onExit()}}
  cam.rotation.set(pitch,yaw,0,'YXZ');
  // what are we looking at?
  ray.setFromCamera({x:0,y:0},cam);const hits=ray.intersectObjects(items.map(i=>i.mesh),false);const nt=hits.length?items.find(i=>i.mesh===hits[0].object):null;
  if(nt!==target){target=nt;opt.onTarget&&opt.onTarget(nt?{type:nt.type,label:nt.label,read:nt.read,done:nt.done}:null)}
  // animate
  for(const it of items){if(it.type==='note'&&!it.read){it.glow.intensity=.55+Math.sin(t*2.4+it.g.position.x)*.25;it.mesh.material.emissiveIntensity=.35+Math.sin(t*2.4+it.g.position.x)*.15}}
  let litN=0;zl.forEach((z,i)=>{const goal=z.on?1:0;if(z.on&&t-z.t0<.7)z.v=Math.random()<.5?1:.15;else z.v+=(goal-z.v)*Math.min(1,dt*4);z.L.intensity=z.v*9;z.bulb.material.emissiveIntensity=z.v*3;if(z.on)litN++});
  const full=litN>=8?1:0;fill.intensity+=((full?.9:litN*.05)-fill.intensity)*dt*2;hemi.intensity=.9+litN*.06;
  for(const [m,zone,always] of screens){const on=always||(zone>=0&&zl[zone]&&zl[zone].on);m.material.emissiveIntensity+=((on?1.1:.05)-m.material.emissiveIntensity)*dt*3}
  liquid.position.y=1.17+Math.sin(t*1.5)*.01;
  for(let i=0;i<FN;i++){const [a,s,b]=fph[i],v=Math.max(0,Math.sin(t*s*2+a))**3;fc[i*3]=v*.9;fc[i*3+1]=v;fc[i*3+2]=v*.35;fp[i*3]+=Math.sin(t*.4+b)*.002;fp[i*3+1]+=Math.cos(t*.5+a)*.0015}fg.attributes.color.needsUpdate=true;fg.attributes.position.needsUpdate=true;
  if(doorOpen&&doorT<1){doorT=Math.min(1,doorT+dt*.5);leafL.position.x=-.5-doorT*.95;leafR.position.x=.5+doorT*.95}
  exitSign.material.emissiveIntensity=1.2+(doorOpen?Math.sin(t*4)*.6:0);
  R.render(S,cam)}
 let raf=requestAnimationFrame(frame);

 return {
  setZones(arr,instant){arr.forEach((on,i)=>{const z=zl[i];if(!z)return;if(on&&!z.on){z.t0=instant?-9:t;if(instant)z.v=1}z.on=on?1:0})},
  markRead(id){const it=items.find(i=>i.id===id);if(it&&!it.read){it.read=true;it.mesh.material=readMat;it.glow.intensity=0;target=null}},
  markDone(id){const it=items.find(i=>i.id===id);if(it){it.done=true;it.led.material.emissive.set('#4f9');it.glow.color.set('#5f9');target=null}},
  openDoor(){if(!doorOpen){doorOpen=1;const i=boxes.indexOf(doorBlock);if(i>=0)boxes.splice(i,1)}},
  pause(p){paused=!!p;for(const k in keys)keys[k]=0;if(paused&&document.pointerLockElement)document.exitPointerLock()},
  resume(){paused=false;reqLock()},
  setKey(k,v){keys[k]=v?1:0},
  look(dx,dy){yaw-=dx;pitch=Math.max(-1.3,Math.min(1.3,pitch-dy))},
  pos(){return {x:cam.position.x,z:cam.position.z,yaw}},
  place(x,z,y){cam.position.x=x;cam.position.z=z;if(y!=null)yaw=y},
  lockPointer:reqLock,
  dispose(){cancelAnimationFrame(raf);removeEventListener('keydown',kd);removeEventListener('keyup',ku);removeEventListener('resize',resize);if(document.pointerLockElement)document.exitPointerLock();R.dispose();cv.remove()}
 };
}
