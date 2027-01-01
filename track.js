// Track: every road piece is turned into samples one metre apart. Physics, bots and meshes all read them.
const DEG=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*(3-2*t);
const SURF={
  classic:{n:'Classic',c:0xff6a13,lip:0xffb37a,line:0xffe2c4,css:'#ff6a13',grip:9.5,max:24},
  ice:{n:'Ice',c:0x9fe3ff,lip:0xffffff,line:0xffffff,css:'#9fe3ff',grip:1.35,max:24,acc:.7,brake:.4},
  mud:{n:'Mud',c:0x8a5a34,lip:0x5f3b20,line:0x6e4526,css:'#8a5a34',grip:3.2,max:16,acc:.8,brake:.8},
  turbo:{n:'Turbo',c:0x7a35ff,lip:0xff4fc3,line:0x3df0ff,css:'#7a35ff',grip:6.5,max:33}};
// No piece has walls: every edge is open. b.run(length,{turn,y(t),w,gap,roll,hole}) ; b.haz(type,back,lat) ; b.box(back)
const PIECES={
  straight:{n:'Straight',f(b){b.run(24);b.box(0);b.run(22)}},
  turn:{n:'Corner',turn:90,f(b){b.run(9);b.run(34,{turn:90});b.box(17);b.run(9)}},
  bend:{n:'Slope bend',turn:45,f(b){b.run(8);b.run(30,{turn:45,y:t=>-4*ease(t)});b.box(0);b.run(8)}},
  snake:{n:'Snake',turn:45,f(b){b.run(18,{turn:45});b.run(34,{turn:-90});b.box(16);b.run(18,{turn:45})}},
  bank:{n:'Bank turn',turn:90,f(b){b.run(8);b.run(40,{turn:90,w:13,roll:t=>28*DEG*Math.sin(Math.PI*t)});b.box(20);b.run(8)}},
  hill:{n:'Big hill',f(b){b.run(24,{y:t=>7*ease(t)});b.run(6);b.run(26,{y:t=>-7*ease(t)});b.box(0);b.run(6)}},
  jump:{n:'Jump',f(b){b.run(16);b.pad(8);b.run(15,{y:t=>4.6*t*t});b.run(12,{gap:1,y:t=>-5.6*t});b.run(24,{w:14,y:t=>1*ease(t)});b.box(6)}},
  drop:{n:'Big drop',f(b){b.run(10);b.run(30,{y:t=>-10*ease(t)});b.box(0);b.run(12)}},
  loop:{n:'Loop',f(b){b.run(16);b.pad(9);b.loop(8.5);b.run(16)}},
  thin:{n:'Thin bridge',f(b){b.run(6);b.run(38,{w:5});b.haz('peg',19,0,.01);b.run(6)}},
  hole:{n:'Split road',f(b){b.run(9);b.run(30,{w:14,hole:2.6});b.box(15,[-4.7,4.7]);b.run(9)}},
  hammers:{n:'Hammers',f(b){b.run(50);b.haz('hammer',38,0,0);b.haz('hammer',25,0,1.6);b.haz('hammer',12,0,3.2)}},
  spinner:{n:'Spinner',f(b){b.run(8);b.run(34,{w:16});b.haz('spin',17,0,0);b.run(8)}},
  crusher:{n:'Crusher',f(b){b.run(46);b.haz('crush',23,0,0);b.box(6)}},
  pegs:{n:'Pinball',f(b){b.run(46,{w:13});for(const [k,l] of [[38,-3.6],[38,3.6],[29,0],[20,-3.6],[20,3.6],[11,0]])b.haz('peg',k,l,0)}},
  cork:{n:'Corkscrew',f(b){b.run(14);b.pad(9);b.cork(5.5,52);b.run(14)}},
  train:{n:'Train',f(b){b.run(46);b.haz('train',22,0,0);b.box(6)}},
  cp:{n:'Checkpoint',f(b){b.run(8);b.cp();b.run(36)}}};
const SHAPES=Object.keys(PIECES).filter(k=>k!=='cp');
const flat=th=>[Math.sin(th),Math.cos(th)];

function makeSamples(track){ // track: [[shape,surface,flip],...]
  const S=[],haz=[],boxes=[],pads=[],cps=[],parts=[];let x=0,y=0,z=0,th=0,minY=0;
  for(const [shape,surf,flip] of track){
    const from=S.length,m=flip?-1:1;
    const push=o=>{S.push({x,y,z,th,w:11,surf,...o});minY=Math.min(minY,y)};
    const b={
      run(n,o={}){const y0=y,w0=S.length?S.at(-1).w:11,{turn=0,y:yf,roll,...rest}=o,w=o.w||11;
        for(let i=1;i<=n;i++){const d=turn*DEG*m/n;th+=d/2;const [fx,fz]=flat(th);x+=fx;z+=fz;th+=d/2;if(yf)y=y0+yf(i/n);
          push({...rest,w:lerp(w0,w,Math.min(1,i/5)),roll:roll?roll(i/n)*Math.sign(turn*m):0})}},
      loop(R){const n=Math.round(2*Math.PI*R),[fx,fz]=flat(th),rx=-fz,rz=fx,x0=x,y0=y,z0=z,sh=13*m;
        for(let i=1;i<=n;i++){const a=i/n*2*Math.PI,f=R*Math.sin(a),q=sh*ease(i/n);x=x0+fx*f+rx*q;z=z0+fz*f+rz*q;y=y0+R*(1-Math.cos(a));
          S.push({x,y,z,th,w:9,surf,loop:a})}y=y0},
      cork(R,n){const [fx,fz]=flat(th),rx=-fz,rz=fx,x0=x,y0=y,z0=z;for(let i=1;i<=n;i++){const a=i/n*2*Math.PI*m,q=R*Math.sin(a);x=x0+fx*i+rx*q;z=z0+fz*i+rz*q;y=y0+R*(1-Math.cos(a));S.push({x,y,z,th,w:9,surf,loop:a,cork:1})}y=y0},
      haz(k,back,lat,ph){haz.push({k,s:S.length-1-back,lat:lat*m,ph})},
      box(back,l=[-3.2,0,3.2]){for(const lat of l)boxes.push({s:S.length-1-back,lat,id:boxes.length})},
      pad(back){pads.push({s:S.length-1-back})},
      cp(){cps.push(S.length-1)}};
    if(!S.length)push({});
    PIECES[shape].f(b);parts.push([from,S.length]);
  }
  S.forEach((p,i)=>{ // frames: f forward, r right, u up
    const a=S[Math.max(0,i-1)],c=S[Math.min(S.length-1,i+1)];let f;
    if(p.cork)f=[...flat(p.th)].flatMap((v,k)=>k?[0,v]:[v]);else if(p.loop!==undefined){const [fx,fz]=flat(p.th);f=[fx*Math.cos(p.loop),Math.sin(p.loop),fz*Math.cos(p.loop)]}
    else{const [fx,fz]=flat(p.th),sl=p.gap||a.gap||c.gap||a.loop||c.loop?0:clamp((c.y-a.y)/Math.max(1,Math.hypot(c.x-a.x,c.z-a.z)),-1,1),l=Math.hypot(1,sl);f=[fx/l,sl/l,fz/l]}
    const r0=[-Math.cos(p.th),0,Math.sin(p.th)],u0=cross(r0,f),ro=p.cork?p.loop:p.roll||0,cr=Math.cos(ro),sr=Math.sin(ro);
    p.f=f;p.r=r0.map((v,k)=>v*cr+u0[k]*sr);p.u=cross(p.r,f);p.sl=f[1]/Math.max(.2,Math.hypot(f[0],f[2]))});
  return{S,haz,boxes,pads,cps,parts,minY,end:{x,y,z,th}};
}
function cross(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
// Heading stays within a quarter turn of "forward", so the road can never run into itself.
function flipOk(track,shape,flip){const t=PIECES[shape].turn;if(!t)return true;const th=makeSamples(track).end.th/DEG;return Math.abs(th+(flip?-t:t))<=91}
function frameAt(S,s){const i=clamp(Math.floor(s),0,S.length-2),t=clamp(s-i,0,1),a=S[i],b=S[i+1],mix=k=>a[k].map((v,j)=>lerp(v,b[k][j],t));return{p:[lerp(a.x,b.x,t),lerp(a.y,b.y,t),lerp(a.z,b.z,t)],f:mix('f'),u:mix('u'),r:mix('r')}}

/* ---- meshes ---- */
const V3=THREE.Vector3,MAT={v:new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})};
const mat=c=>MAT[c]??=new THREE.MeshLambertMaterial({color:c});
const mesh=(g,c,x=0,y=0,z=0)=>{const m=new THREE.Mesh(g,mat(c));m.position.set(x,y,z);m.castShadow=true;return m};
function ribbon(S,a,b,span,out){ // span(p) -> [left,right,lipL,lipR]
  const P=(p,l,h)=>[p.x+p.r[0]*l+p.u[0]*h,p.y+p.r[1]*l+p.u[1]*h,p.z+p.r[2]*l+p.u[2]*h],col=new THREE.Color();
  const prof=p=>{const [l,r,ll,lr]=span(p),m=(l+r)/2;return[[l-.45,ll],[l,ll],[l,0],[m-.2,0],[m+.2,0],[r,0],[r,lr],[r+.45,lr],[r+.45,-.9],[l-.45,-.9]].map(q=>P(p,...q))};
  for(let i=a;i<b;i++){const p=S[i],q=S[i+1];if(p.gap||q.gap)continue;const A=prof(p),B=prof(q),c=SURF[p.surf]||SURF.classic,cols=[c.lip,c.lip,c.c,(i%6<3)?c.line:c.c,c.c,c.lip,c.lip,c.lip,c.lip,c.lip];
    for(let k=0;k<10;k++){const n=(k+1)%10;col.setHex(p.check!==undefined&&k>1&&k<5?((i+k)%2?0xffffff:0x1c2140):cols[k]);if(k>6)col.multiplyScalar(.8);
      for(const v of [A[k],A[n],B[k],A[n],B[n],B[k]]){out.p.push(...v);out.c.push(col.r,col.g,col.b)}}}
}
function buildPiece(T,k){
  const {S}=T,[a,b]=T.parts[k],g=new THREE.Group(),out={p:[],c:[]},lip=p=>p.wall?1.1:p.lip?.45:.02,from=Math.max(0,a-1);
  let i=from;while(i<b-1){const h=!!S[i+1].hole;let j=i;while(j<b-1&&!!S[j+1].hole===h)j++;
    if(h){ribbon(S,i,j,p=>[-p.w/2,-(p.hole||.3),lip(p),.02],out);ribbon(S,i,j,p=>[p.hole||.3,p.w/2,.02,lip(p)],out)}else ribbon(S,i,j,p=>[-p.w/2,p.w/2,lip(p),lip(p)],out);i=j}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(out.p,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(out.c,3));geo.computeVertexNormals();
  const road=new THREE.Mesh(geo,MAT.v);road.receiveShadow=road.castShadow=true;g.add(road);
  const at=(s,lat,o)=>{const p=S[clamp(s,0,S.length-1)];o.matrixAutoUpdate=true;o.position.set(p.x+p.r[0]*lat,p.y+p.r[1]*lat,p.z+p.r[2]*lat);o.rotation.y=p.th;g.add(o);return o};
  for(let s=a+6;s<b;s+=16){const p=S[s];if(p.gap||p.loop!==undefined)continue;const h=70,m=mesh(new THREE.CylinderGeometry(.55,.8,h,8),0xf4f1ff,p.x,p.y-h/2-.9,p.z);m.castShadow=false;g.add(m)}
  for(const q of T.pads)if(q.s>=a&&q.s<b)for(let n=0;n<3;n++){const sh=new THREE.Shape();sh.moveTo(-2,0);sh.lineTo(0,1.6);sh.lineTo(2,0);sh.lineTo(2,-1);sh.lineTo(0,.6);sh.lineTo(-2,-1);const m=new THREE.Mesh(new THREE.ShapeGeometry(sh),new THREE.MeshBasicMaterial({color:0x3df0ff,side:THREE.DoubleSide}));m.rotation.x=Math.PI/2;const o=new THREE.Group();o.add(m);at(q.s+n*2,0,o);o.position.y+=.08}
  for(const s of T.cps)if(s>=a&&s<b){const o=new THREE.Group();for(const x of [-6.3,6.3])o.add(mesh(new THREE.CylinderGeometry(.45,.45,8,10),0xffffff,x,4,0));for(let n=0;n<14;n++)for(let r=0;r<2;r++)o.add(mesh(new THREE.BoxGeometry(.9,.9,.5),(n+r)%2?0x1c2140:0xffffff,-5.85+n*.9,7.2+r*.9,0));at(s,0,o)}
  for(const h of T.haz)if(h.s>=a&&h.s<b){const o=new THREE.Group();let mv=o;
    if(h.k==='peg'){if(h.ph===.01)continue;o.add(mesh(new THREE.CylinderGeometry(1,1.15,2,14),0xff3b5c,0,1,0),mesh(new THREE.CylinderGeometry(1.2,1.2,.35,14),0xffffff,0,1.6,0))}
    if(h.k==='hammer'){for(const x of [-7.4,7.4])o.add(mesh(new THREE.CylinderGeometry(.3,.4,10,8),0xffd02e,x,4.6,0));o.add(mesh(new THREE.BoxGeometry(15.4,.5,.5),0xffd02e,0,9.6,0));mv=new THREE.Group();mv.position.y=9.4;const head=mesh(new THREE.CylinderGeometry(1.35,1.35,3.4,14),0xe3202b,0,-8,0);head.rotation.z=Math.PI/2;mv.add(mesh(new THREE.CylinderGeometry(.18,.18,7,6),0x1c2140,0,-3.8,0),head);o.add(mv)}
    if(h.k==='spin'){mv=new THREE.Group();mv.position.y=.95;for(let n=0;n<8;n++)mv.add(mesh(new THREE.BoxGeometry(1.6,1,1),n%2?0xffffff:0xe3202b,-5.6+n*1.6,0,0));o.add(mv,mesh(new THREE.CylinderGeometry(1.1,1.3,2.4,14),0xffd02e,0,1.2,0))}
    if(h.k==='crush'){for(const x of [-7,7])o.add(mesh(new THREE.CylinderGeometry(.3,.4,11,8),0xffd02e,x,5.2,0));o.add(mesh(new THREE.BoxGeometry(14.6,.6,.6),0xffd02e,0,10.6,0));mv=mesh(new THREE.BoxGeometry(5.6,3,4),0x5b6388,0,3,0);for(let n=-2;n<=2;n++){const t=mesh(new THREE.BoxGeometry(.5,.62,4.06),0xffd02e,n*1.1,-1.2,0);t.rotation.z=.5;mv.add(t)}mv.add(mesh(new THREE.CylinderGeometry(.35,.35,5,8),0x1c2140,0,3.8,0));o.add(mv)}
    if(h.k==='train'){for(const z of [-.9,.9])o.add(mesh(new THREE.BoxGeometry(76,.12,.2),0xcfd6ea,0,.1,z));for(let n=-19;n<=19;n++)o.add(mesh(new THREE.BoxGeometry(.6,.08,3),0x8a5a34,n*2,.04,0));h.lamps=[];for(const x of [-6.6,6.6]){o.add(mesh(new THREE.CylinderGeometry(.15,.15,3.4,8),0xffffff,x,1.7,-3));const l=new THREE.Mesh(new THREE.SphereGeometry(.5,10,8),new THREE.MeshBasicMaterial({color:0x5a1015}));l.position.set(x,3.6,-3);o.add(l);h.lamps.push(l)}
      mv=new THREE.Group();for(let n=0;n<3;n++){const c=[0xe3202b,0x1f7bff,0x25b34b][n];mv.add(mesh(new THREE.BoxGeometry(5.4,2.6,2.8),c,(1-n)*6,1.9,0),mesh(new THREE.BoxGeometry(5.6,.3,3),0x1c2140,(1-n)*6,3.3,0));for(const z of [-1.3,1.3])for(const q of [-1.6,1.6]){const w=mesh(new THREE.CylinderGeometry(.6,.6,.3,12),0x1c2140,(1-n)*6+q,.6,z);w.rotation.x=Math.PI/2;mv.add(w)}}mv.add(mesh(new THREE.CylinderGeometry(.5,.35,1.4,10),0x1c2140,7,3.9,0));o.add(mv)}
    at(h.s,h.lat,o);h.mv=mv}
  for(const x of T.boxes)if(x.s>=a&&x.s<b){const m=mesh(new THREE.BoxGeometry(1.5,1.5,1.5),0xffd02e);const e=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),new THREE.LineBasicMaterial({color:0x1c2140}));m.add(e);at(x.s,x.lat,m);m.position.y+=1.3;x.m=m}
  return g;
}
const crushY=(h,T)=>{const t=(((T+h.ph)%3.2)+3.2)%3.2;return t<.25?lerp(5.5,1.5,(t/.25)**2):t<.75?1.5:t<1.6?lerp(1.5,5.5,(t-.75)/.85):5.5+(t>2.2?Math.sin(t*60)*.12:0)};
// the train runs from the right edge of its rails to the left, then waits
const trainL=(h,T)=>{const t=(((T+h.ph)%5.5)+5.5)%5.5;return 62-t*32},TRAIN=9;
const hammerA=(h,T)=>1.05*Math.sin(T*2.1+h.ph),spinA=(h,T)=>T*1.7+h.ph;
function moveHazards(T,time){for(const h of T.haz){if(!h.mv)continue;if(h.k==='hammer')h.mv.rotation.z=hammerA(h,time);else if(h.k==='spin')h.mv.rotation.y=spinA(h,time);else if(h.k==='crush')h.mv.position.y=crushY(h,time);else if(h.k==='train'){const l=trainL(h,time);h.mv.position.x=-l;h.mv.visible=Math.abs(l)<46;const on=l>-12&&l<62&&(l<50||1)&&(time*4|0)%2;for(const [i,m] of (h.lamps||[]).entries())m.material.color.setHex(l>-12&&(on?i:!i)?0xff2030:0x5a1015)}}}
function icon(shape){ // side view for heights, plan view for corners and hazards
  const T=makeSamples([[shape,'classic',0]]),side=['hill','jump','drop','loop','cork'].includes(shape);let pts=T.S.map(p=>side?[p.z,-p.y*1.6]:[p.z,-p.x]),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const x0=Math.min(...xs)-6,x1=Math.max(...xs)+6,y0=Math.min(...ys)-9,y1=Math.max(...ys)+9;let d='',up=true;T.S.forEach((p,i)=>{if(p.gap){up=true;return}d+=(up?'M':'L')+pts[i].map(v=>v.toFixed(1));up=false});
  const sw=side?3:shape==='thin'?4:9,dots=T.haz.map(h=>{const p=T.S[h.s];return h.ph===.01?'':`<circle cx="${p.z}" cy="${-p.x+h.lat}" r="${h.k==='spin'?6:2.4}" fill="${h.k==='crush'?'#5b6388':'#e3202b'}"/>${h.k==='train'?`<path d="M${p.z} -9v18" stroke="#1c2140" stroke-width="4" stroke-dasharray="2 1.4"/>`:''}`}).join('');
  return`<svg viewBox="${x0} ${y0} ${x1-x0} ${y1-y0}"><path d="${d}" fill="none" stroke="#ff6a13" stroke-width="${sw}" stroke-linejoin="round"/>${shape==='hole'?'<path d="M12 0h24" stroke="#fff" stroke-width="3.6"/>':''}${dots}</svg>`}
