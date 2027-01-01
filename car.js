// Car model and physics. Each phone simulates its own car; the host also simulates the bots.
const CARC=[0xe3202b,0x1f7bff,0x25b34b,0xffc400,0xb03bff,0xff5fb0],CSS=CARC.map(c=>'#'+c.toString(16).padStart(6,'0'));
const ITEMS=['','Rocket','Mine','Boost','Shockwave','Giant','Mortar','Goo','Tesla'],G0=26,RAD=1.4;
function rbox(w,h,d,r=.25){const s=new THREE.Shape(),x=w/2-r,y=h/2-r;s.moveTo(-x,-h/2);s.lineTo(x,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-y);s.lineTo(w/2,y);s.quadraticCurveTo(w/2,h/2,x,h/2);s.lineTo(-x,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,y);s.lineTo(-w/2,-y);s.quadraticCurveTo(-w/2,-h/2,-x,-h/2);const g=new THREE.ExtrudeGeometry(s,{depth:d-.2,bevelSize:.1,bevelThickness:.1,bevelSegments:1,curveSegments:3});g.translate(0,0,-(d-.2)/2);return g}
function carMesh(slot){ // six different toy cars, faces +z, x is the car's left
  const g=new THREE.Group(),c=CARC[slot],ink=0x1c2140,glass=0xbfeeff,add=(...m)=>g.add(...m);
  add(mesh(rbox(1.9,.8,3.2),c,0,.75,0));
  if(slot===0)add(mesh(rbox(1.4,.65,1.3),glass,0,1.4,-.2),mesh(rbox(2.1,.15,.6,.05),ink,0,1.75,-1.45),mesh(rbox(.4,.06,3.1,.02),0xffffff,0,1.17,.02));
  if(slot===1)add(mesh(rbox(1.6,.9,1.1),glass,0,1.5,.35),mesh(rbox(1.7,.2,1.2),c,0,1.98,.35),mesh(rbox(1.6,.5,1.1),0xffb37a,0,1.2,-.95));
  if(slot===2)add(mesh(rbox(1.2,.5,1),ink,0,1.2,-.3),mesh(new THREE.TorusGeometry(.8,.1,6,14,Math.PI),0xffffff,0,1.1,-.6),mesh(new THREE.SphereGeometry(.42,12,10),0xffe2c4,0,1.6,-.25));
  if(slot===3)add(mesh(rbox(1.5,.75,1.8),glass,0,1.45,-.15),mesh(rbox(1.6,.15,1.9),c,0,1.88,-.15),mesh(rbox(.8,.35,.4,.08),0xffffff,0,2.12,-.1),mesh(rbox(1.94,.18,2.2,.05),ink,0,.95,0));
  if(slot===4)add(mesh(rbox(1.75,1.3,2),0xffffff,0,1.65,-.5),mesh(rbox(1.5,.8,.6),glass,0,1.45,.75),mesh(new THREE.ConeGeometry(.42,.9,10),0xffb347,0,2.7,-.4),mesh(new THREE.SphereGeometry(.45,12,10),0xff8fc8,0,3.2,-.4));
  if(slot===5)add(mesh(new THREE.SphereGeometry(1,14,10,0,7,0,Math.PI/2),glass,0,1.05,-.1),mesh(new THREE.ConeGeometry(.2,.5,6),0xffffff,.6,1.9,-.3),mesh(new THREE.ConeGeometry(.2,.5,6),0xffffff,-.6,1.9,-.3));
  g.wheels=[];for(const x of [-1,1])for(const z of [-1,1]){const w=mesh(new THREE.CylinderGeometry(.52,.52,.45,12),ink,x,.5,z),h=mesh(new THREE.CylinderGeometry(.24,.24,.48,8),0xffffff);w.rotation.z=Math.PI/2;w.add(h);g.add(w);g.wheels.push(w)}
  for(const x of [-.6,.6]){const e=mesh(new THREE.SphereGeometry(.3,10,8),0xffffff,x,.95,1.55),p=mesh(new THREE.SphereGeometry(.15,8,6),ink,0,0,.2);e.add(p);g.add(e)}
  const hull=new THREE.Mesh(rbox(2.12,1.02,3.42),new THREE.MeshBasicMaterial({color:ink,side:THREE.BackSide}));hull.position.y=.75;g.add(hull);
  return g}
const newCar=slot=>({slot,x:0,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,i:0,lat:0,rail:-1,v:0,air:0,spin:0,boost:0,big:0,item:0,fell:0,run:-1,hitAt:{},pad:0,ai:{},safe:0,slip:0,goo:0,tesla:0,ghost:0});
function putCar(c,T,s,lat,run){const p=T.S[s];Object.assign(c,newCar(c.slot),{x:p.x+p.r[0]*lat,y:p.y,z:p.z+p.r[2]*lat,yaw:p.th,i:s,lat,run,safe:1.2})}
function locate(c,S){const d=i=>(S[i].x-c.x)**2+(S[i].z-c.z)**2;let i=c.i;
  while(i<S.length-1&&S[i+1].loop===undefined&&d(i+1)<d(i))i++;while(i>0&&S[i-1].loop===undefined&&d(i-1)<d(i))i--;
  if(i<S.length-1&&S[i+1].loop!==undefined){const p=S[i];if((c.x-p.x)*Math.sin(p.th)+(c.z-p.z)*Math.cos(p.th)>0)c.enter=i+1}
  c.i=i;const p=S[i],[fx,fz]=flat(p.th),dx=c.x-p.x,dz=c.z-p.z;c.lat=-dx*fz+dz*fx;c.along=dx*fx+dz*fz;return p}
function groundY(c,p){if(p.gap||c.along>1.5||c.along<-1.5&&c.i===0)return null;if(Math.abs(c.lat)>p.w/2+.35||p.hole&&Math.abs(c.lat)<p.hole-.3)return null;const y=p.y+p.sl*c.along+p.r[1]*c.lat;return c.y<y-1.4?null:y}
function knock(c,ax,az,up,spin){c.vx+=ax;c.vz+=az;c.vy=Math.max(c.vy,up);if(up>0){c.y+=.1;c.air=1}c.spin=Math.max(c.spin,spin)}
// inp: {st:-1..1 (left +), g, b}. fx(name,x,y,z) reports things worth showing.
function stepCar(c,inp,T,time,dt,others,fx){
  const S=T.S;if(c.fell===2)return;
  c.spin=Math.max(0,c.spin-dt);c.boost=Math.max(0,c.boost-dt);c.big=Math.max(0,c.big-dt);for(const k of ['safe','slip','goo','tesla'])c[k]=Math.max(0,c[k]-dt);
  // just respawned: nobody can push this car, and it only turns solid again once it is clear of the others
  if(c.ghost>0){c.ghost-=dt;if(c.ghost<=0)c.ghost=others.some(o=>o!==c&&!o.fell&&Math.hypot(o.x-c.x,o.z-c.z)<3.4&&Math.abs(o.y-c.y)<3)?.1:0}
  if(c.spin>0)inp={st:0,g:0,b:0};
  if(c.rail>=0){ // inside a loop the car sticks to the road while it is fast enough
    const F=frameAt(S,c.rail);c.v+=((inp.g?16:-3)-(inp.b?25:0)-F.f[1]*9)*dt;c.v=Math.min(c.v,c.boost>0?36:28);c.lat-=inp.st*8*dt;
    for(const o of others)if(o!==c&&o.rail>=0&&!(c.ghost>0||o.ghost>0)&&Math.abs(o.rail-c.rail)<3.2&&Math.abs(o.lat-c.lat)<2.6)c.lat+=(c.lat>=o.lat?1:-1)*9*dt; // shoving works in loops too
    if(Math.abs(c.lat)>5){const N=frameAt(S,c.rail);c.vx=N.f[0]*c.v*.4+N.r[0]*c.lat;c.vz=N.f[2]*c.v*.4+N.r[2]*c.lat;c.vy=0;c.rail=-1;c.fell=1;fx('fall',c.x,c.y,c.z);return}
    c.rail+=c.v*dt;c.i=Math.floor(c.rail);
    const N=frameAt(S,c.rail);c.x=N.p[0]+N.r[0]*c.lat;c.y=N.p[1]+N.r[1]*c.lat;c.z=N.p[2]+N.r[2]*c.lat;c.yaw=S[c.i].th;c.vx=N.f[0]*c.v;c.vz=N.f[2]*c.v;c.vy=N.f[1]*c.v;
    if(S[c.i+1]?.loop===undefined){c.rail=-1;c.i++;c.vy=0}
    else if(c.v<6&&N.u[1]<.6||c.v<1){c.rail=-1;c.fell=1;c.spin=9;fx('fall',c.x,c.y,c.z)}
    return}
  const p0=S[c.i],sf=SURF[p0.surf]||SURF.classic,[fx0,fz0]=flat(c.yaw);
  let vf=c.vx*fx0+c.vz*fz0,vs=-c.vx*fz0+c.vz*fx0;
  if(!c.air&&!c.fell){
    const max=c.goo>0?8:(c.boost>0?35:sf.max)*(c.big>0?1.08:1),acc=(c.boost>0?45:sf.max>30?30:21)*(sf.acc||1);
    if(c.spin<=0){if(inp.g&&vf<max)vf=Math.min(max,vf+acc*dt);if(inp.b)vf=vf>0?Math.max(0,vf-42*(sf.brake||1)*dt):Math.max(-9,vf-16*dt)}
    if(vf>max)vf-=(c.goo>0?60:20)*dt;if(!inp.g&&!inp.b)vf-=vf*.7*dt;vf-=p0.f[1]*7*dt;
    vs*=Math.exp(-(Math.min(c.spin>0?1.2:9,c.slip>0?1.1:9,sf.grip))*dt);
    c.yaw+=inp.st*3.15*dt*clamp(vf/6,-1,1)*(vf>26?.88:1)*(c.goo>0?.6:1);
  }else c.yaw+=inp.st*.9*dt;
  const g1=fx0,g2=fz0; // speed keeps its old direction when the nose turns; only grip pulls it round
  c.vx=g1*vf-g2*vs;c.vz=g2*vf+g1*vs;c.x+=c.vx*dt;c.z+=c.vz*dt;c.v=vf;
  let p=locate(c,S);
  if(c.enter!==undefined){const e=c.enter;c.enter=undefined;if(!c.air&&vf>2){c.rail=e;c.v=Math.max(vf,17);c.lat=clamp(c.lat,-3.6,3.6);return}}
  const gy=c.fell?null:groundY(c,p);
  if(c.air||gy===null){c.vy-=G0*dt;c.y+=c.vy*dt;c.air=1;if(gy!==null&&c.y<=gy){c.y=gy;if(c.vy<-14)fx('land',c.x,c.y,c.z);c.air=0;c.vy=0}}
  else{const vy=clamp((gy-c.y)/dt,-25,14),free=c.y+(c.vy-G0*dt)*dt;if(free>gy+.03&&c.vy>1){c.y=free;c.vy-=G0*dt;c.air=1}else{c.vy=lerp(c.vy,vy,.4);c.y=gy}}
  if(!c.fell&&c.y<p.y-3){c.fell=1;fx('fall',c.x,c.y,c.z)}
  if(c.fell){c.fallT=(c.fallT||0)+dt;if(c.fallT>2.5)c.fell=2;return}
  // pads and hazards
  for(const q of T.pads)if(Math.abs(c.i-q.s-2)<4&&Math.abs(c.lat)<2.6&&!c.air&&c.boost<.5){c.boost=.7;fx('boost',c.x,c.y,c.z)}
  const R=RAD*(c.big>0?1.7:1),P=S[c.i],[F1,F2]=flat(P.th),push=(al,la,up,sp)=>knock(c,F1*al-F2*la,F2*al+F1*la,up,sp);
  if(c.safe<=0)for(const h of T.haz){const ds=c.i+c.along-h.s,dl=c.lat-h.lat;if(Math.abs(ds)>9||h.ph===.01)continue;
    if(h.k==='peg'){const d=Math.hypot(ds,dl);if(d<R+1&&c.y<P.y+2.5){const n=[ds/(d||1),dl/(d||1)],vn=(c.vx*F1+c.vz*F2)*n[0]+(-c.vx*F2+c.vz*F1)*n[1];if(vn<0){push(-n[0]*vn*1.4+n[0]*2,-n[1]*vn*1.4+n[1]*2,0,0);fx('bump',c.x,c.y,c.z)}}}
    if(h.k==='hammer'){const a=hammerA(h,time);if(Math.abs(ds)<R+1&&Math.abs(c.lat+Math.sin(a)*8)<R+1.6&&c.y-P.y<4){const d=-Math.sign(Math.cos(time*2.1+h.ph))||1;push(-3,d*12,5,.6);c.safe=.8;fx('bonk',c.x,c.y,c.z)}}
    if(h.k==='spin'){const a=spinA(h,time),ux=-Math.sin(a),uy=-Math.cos(a),al=ds*ux+dl*uy,pe=-ds*uy+dl*ux;if(Math.abs(al)<6.6&&Math.abs(pe)<R+.5&&c.y-P.y<2){const w=al>0?1:-1,k=8+Math.abs(al)*1.6;push(uy*w*k,-ux*w*k,4,.6);c.safe=.6;fx('bonk',c.x,c.y,c.z)}}
    if(h.k==='crush'){const y=crushY(h,time);if(y<3.2&&c.y-P.y<y+1.5){ // y-1.5 is the underside of the block
      if(Math.abs(ds)<1.9&&Math.abs(dl)<2.7){c.flat=1;c.fell=2;fx('squash',c.x,c.y,c.z);return} // really underneath when it comes down
      const ox=3.2-Math.abs(ds),oy=3.9-Math.abs(dl);if(ox>0&&oy>0){ // touching it from outside: a solid block, just bounce off
        const al=ox<oy?Math.sign(ds)||1:0,la=al?0:Math.sign(dl)||1,d=al?ox:oy;c.x+=(F1*al-F2*la)*d;c.z+=(F2*al+F1*la)*d;const vn=(c.vx*F1+c.vz*F2)*al+(-c.vx*F2+c.vz*F1)*la;if(vn<0){push(-al*vn*1.3,-la*vn*1.3,0,0);if(vn<-4)fx('bump',c.x,c.y,c.z)}}}}
    if(h.k==='train'){const l=trainL(h,time);if(Math.abs(ds)<R+1.3&&Math.abs(c.lat-l)<TRAIN+.8&&c.y-P.y<3.4){push(0,-27,9,1.6);c.safe=1;c.slip=1;fx('bonk',c.x,c.y,c.z)}}}
  for(const o of others)if(o!==c&&o.tesla>0&&c.safe<=0&&!(c.big>0)&&Math.hypot(o.x-c.x,o.z-c.z)<7.5&&Math.abs(o.y-c.y)<4){c.vx*=.3;c.vz*=.3;c.spin=1;c.safe=1.6;fx('zap',c.x,c.y,c.z)}
  // other cars: each phone works out its own half of the bump. Tyres let go for a moment, so a shove really moves you
  for(const o of others){if(o===c||o.fell||o.rail>=0||c.ghost>0||o.ghost>0||Math.abs(o.y-c.y)>2.2)continue;const dx=c.x-o.x,dz=c.z-o.z,d=Math.hypot(dx,dz)||.01,need=R+RAD*(o.big>0?1.7:1);if(d>=need)continue;
    const nx=dx/d,nz=dz/d,mass=o.big>0&&!(c.big>0)?1:c.big>0&&!(o.big>0)?.1:.5;c.x+=nx*(need-d)*mass;c.z+=nz*(need-d)*mass;
    const vn=(o.vx-c.vx)*nx+(o.vz-c.vz)*nz;if(vn>0&&time-(c.hitAt[o.slot]??-9)>.18){c.hitAt[o.slot]=time;c.slip=.4;const j=(vn*1.2+7)*mass*(o.boost>0?1.5:1);c.vx+=nx*j;c.vz+=nz*j;const jo=(vn*1.2+7)*(1-mass)*(c.boost>0?1.5:1);onHit(c,o,-nx*jo,-nz*jo,c.big>0&&!(o.big>0));if(o.big>0&&!(c.big>0))knock(c,nx*9,nz*9,6,.7);fx('bump',(c.x+o.x)/2,c.y+.6,(c.z+o.z)/2)}}
}
// whoever notices a contact passes the other half of the bump on, so the rammed car always feels it
function takeHit(o,from,x,z,big,time){if(time-(o.hitAt[from]??-9)<=.25||o.fell||o.rail>=0||o.ghost>0)return;o.hitAt[from]=time;o.slip=.4;o.vx+=x;o.vz+=z;if(big)knock(o,0,0,6,.7)}
let onHit=()=>{};
function botInput(c,T,time){
  const S=T.S,A=c.ai,at=k=>S[Math.min(S.length-1,c.i+k)],look=Math.round(7+Math.max(0,c.v)*.35),q=at(look);
  if(time>(A.next||0)){A.next=time+1+Math.random()*1.6;A.off=(Math.random()-.5)*6}
  let off=clamp(A.off||0,-q.w/2+1.7,q.w/2-1.7);if(q.hole||at(look+8).hole)off=(A.off||1)>=0?4.7:-4.7;
  for(const h of T.haz){const d=h.s-c.i;if(d>-2&&d<20&&h.k==='peg'&&h.ph!==.01&&Math.abs(off-h.lat)<2.8)off=h.lat+(off>=h.lat?3:-3)}
  let turn=0;for(let k=4;k<=28;k+=4)turn=Math.max(turn,Math.abs(at(k).th-S[c.i].th));
  let tgt=26-turn*9;for(let k=0;k<30;k+=6)if(at(k).surf==='ice'){let t2=0;for(let q=0;q<50;q+=5)t2=Math.max(t2,Math.abs(at(q).th-S[c.i].th));tgt=Math.min(tgt,24-t2*15);break}tgt=Math.max(6.5,tgt);if(at(10).w<8)tgt=Math.min(tgt,17);
  for(const h of T.haz){const g=h.s-c.i;if(h.k==='crush'&&g>-3&&g<24)off=(A.off||1)>=0?4.4:-4.4;if(h.k==='train'&&g>2&&g<22){const t=time+g/Math.max(9,c.v);if([-.25,0,.25,.5].some(q=>Math.abs(trainL(h,t+q))<TRAIN+7))tgt=g<7?0:7}}
  const tx=q.x+q.r[0]*off-c.x,tz=q.z+q.r[2]*off-c.z,want=Math.atan2(tx,tz),d=Math.atan2(Math.sin(want-c.yaw),Math.cos(want-c.yaw));
  if(at(12).gap||at(24).gap||at(20).loop!==undefined)tgt=40;
  if(c.rail>=0)return{st:clamp(c.lat*.5,-1,1),g:1,b:0};
  return{st:clamp(d*3,-1,1),g:c.v<tgt?1:0,b:c.v>tgt+3?1:0}}
