const $=i=>document.getElementById(i),MAXP=6,LEGS=5,PICKS=5,DIE=46,CP_PTS=10;
const safe=f=>{try{return f()}catch{}},clean=s=>String(s??'').replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu,'').trim().slice(0,12);
let UID=safe(()=>sessionStorage.uid)||Math.random().toString(36).slice(2,12);safe(()=>sessionStorage.uid=UID);
let nick=clean(safe(()=>localStorage.shoveName))||'Player '+(10+Math.random()*89|0),hostId=null;
const BOTN=['Rusty','Turbo Tina','Bolt','Dozer','Zippy','Clunk'];
// G is the shared game. Only the host changes it; everyone else gets copies.
let G={phase:'lobby',t:0,players:[],track:[['cp','classic',0]],leg:0,from:0,run:0,order:[],pot:[],turn:0,n:0,hold:0};
let T=null,time=0,cars=[],shots=[],taken={},me=null;
// a car's data only counts for the life it belongs to: this race plus how often the player has respawned
const runId=p=>G.run*1000+(p.rvn||0);
const mineP=()=>G.players.find(p=>p.id===UID),shuffle=a=>{for(let i=a.length;i>1;){const j=Math.random()*i--|0;[a[i],a[j]]=[a[j],a[i]]}return a};

/* ================= host: rules of the match ================= */
let dirty=true,castAt=0,snapAt=0,doneN=0,deadN=0,lead=0,firstDone=0,cpAt=0,ev=0;
const touch=()=>{dirty=true};
function becomeHost(){net.role='host';hostId=UID;net.away=false;const mid=G.players.length>0,now=performance.now();
  for(const p of G.players)if(!p.bot&&p.id!==UID&&!p.off){p.off=1;p.offT=now}join(UID,nick);
  if(mid&&G.phase==='race'){ // take over the running race exactly where it is, after a short pause for the others to reconnect
    G.hold=3500;const P=G.players;cpAt=Math.max(0,...P.map(p=>p.cp||0));doneN=P.filter(p=>p.st==='done').length;deadN=P.filter(p=>p.st==='dead').length;firstDone=doneN?time:0;lead=Math.max(0,...P.filter(p=>p.st==='race'&&cars[p.slot]).map(p=>cars[p.slot].i));for(const p of P)revived[p.id]=time}
  else if(G.phase==='count'){G.t=Math.max(G.t,4000);time=-G.t/1000}else if(G.phase==='draft')turnTime();touch()}
function join(id,name){let p=G.players.find(p=>p.id===id);if(p){p.off=0;p.name=clean(name)||p.name;return}
  if(G.players.length>=MAXP){const b=G.players.findIndex(p=>p.bot);if(b<0)return;G.players.splice(b,1)}
  const slot=[0,1,2,3,4,5].find(s=>!G.players.some(p=>p.slot===s));G.players.push({id,name:clean(name)||'Player',slot,pts:0,st:'wait',rank:99,rv:0});}
function joined(id,name){join(id,name);touch();net.conns.get(id)?.send({m:'g',g:G,h:UID})}
function left(id){const p=G.players.find(p=>p.id===id);if(!p)return;p.off=1;p.offT=performance.now();if(G.phase==='lobby')G.players=G.players.filter(q=>q!==p);touch()} // a racer gets a few seconds to come back, see hostStep
function startMatch(){
  G.players=G.players.filter(p=>!p.bot&&!p.off);const humans=G.players.length;
  if(humans<2)for(let k=0;k<3;k++){const slot=[0,1,2,3,4,5].find(s=>!G.players.some(p=>p.slot===s));G.players.push({id:'~'+slot,bot:1,name:BOTN[slot],slot,pts:0,rv:0})}
  for(const p of G.players)Object.assign(p,{pts:0,st:'wait',rank:Math.random(),gain:0});
  Object.assign(G,{track:[['cp','classic',0]],leg:0,from:0});startDraft()}
function startDraft(){G.leg++;G.phase='draft';G.order=G.players.filter(p=>!p.off).sort((a,b)=>a.rank-b.rank).map(p=>p.id);G.turn=0;G.picks=Math.max(PICKS,G.order.length);
  const bag=shuffle(SHAPES.slice()),must=['loop','jump'].filter(()=>Math.random()<.5);G.pot=[...new Set([...must,...bag])].slice(0,8);shuffle(G.pot);
  while(G.pot.length<8)G.pot.push('straight');G.from=G.track.length-1;turnTime()}
const picker=()=>G.players.find(p=>p.id===G.order[G.turn%G.order.length]);
function turnTime(){const p=picker();G.t=p?.bot?1100:p?.off?300:15000;touch()}
function pick(i,surf,flip){const shape=G.pot[i];if(!shape||!SURF[surf])return;flip=flip?1:0;if(!flipOk(G.track,shape,flip))flip=1-flip;
  G.track.push([shape,surf,flip]);G.pot.splice(i,1);G.turn++;
  if(G.turn>=G.picks){G.track.push(['cp','classic',0]);startRun(3800)}else turnTime()}
const revived={};
function startRun(ms){G.run++;G.phase='count';G.t=ms;time=-ms/1000;doneN=deadN=firstDone=cpAt=0;lead=0;taken={};
  for(const p of G.players){p.st=p.off?'dead':'race';p.rank=99;p.gain=0;p.rv=0;p.rvn=0;p.cp=0;delete revived[p.id]}touch()}
function kill(p,why){if(p.st!=='race')return;p.st='dead';p.rank=50-deadN++;cast({m:'ev',e:'dead',slot:p.slot,why});touch()}
function finish(p){if(p.st!=='race')return;p.st='done';p.rank=++doneN;if(!firstDone)firstDone=time;touch()}
function endRun(){const last=G.leg>=LEGS;G.phase=last?'podium':'result';G.t=last?0:4500;touch()}
const goalOf=()=>T.cps.at(-1),startS=()=>T.cps[0];
function hostStep(dt,now){
  const hold=G.hold>0;if(hold){G.hold=Math.max(0,G.hold-dt*1000);const all=!G.players.some(p=>p.off&&now-p.offT<3000);if(all&&G.hold>1200)G.hold=1200;if(!G.hold)touch()}
  if(G.t>0&&!hold)G.t=Math.max(0,G.t-dt*1000);
  if(G.phase==='race'&&!hold)for(const p of G.players)if(p.off&&!p.bot&&p.st==='race'&&now-p.offT>5000)kill(p,'left');
  const gone=G.players.filter(p=>p.off&&!p.bot&&now-(p.offT||now)>25000);if(gone.length){G.players=G.players.filter(p=>!gone.includes(p));if(G.phase==='draft'){const cur=G.order[G.turn%G.order.length];G.order=G.order.filter(id=>G.players.some(p=>p.id===id));if(cur){const i=G.order.indexOf(cur);while(G.order.length&&i>=0&&G.turn%G.order.length!==i&&G.turn<G.picks-1)G.turn++}turnTime()}touch()}
  if(G.phase==='draft'&&!G.t){const i=Math.random()*G.pot.length|0,s=picker()?.bot?['classic','classic','ice','mud','turbo'][Math.random()*5|0]:'classic';pick(i,s,Math.random()<.5?1:0)}
  else if(G.phase==='count'&&!G.t){G.phase='race';time=0;touch()}
  else if(G.phase==='result'&&!G.t){startDraft()}
  else if(G.phase==='race'&&T&&!hold){
    const goal=goalOf(),run=G.players.filter(p=>p.st==='race'),pos=p=>{const c=cars[p.slot];return c&&c.run===runId(p)?c.i:null};
    for(const p of run){const c=cars[p.slot],s=pos(p);if(s===null){if(time>(revived[p.id]??0)+6)kill(p,'left');continue}if(c.fell)kill(p,c.flat?'squash':'fall');else{while(p.cp+1<T.cps.length&&s>=T.cps[p.cp+1]){p.cp++;p.pts+=CP_PTS;p.gain+=CP_PTS;cast({m:'ev',e:'cp',slot:p.slot,n:p.cp});touch()}if(s>=goal)finish(p)}lead=Math.max(lead,Math.min(s,goal))}
    for(const p of run)if(p.st==='race'&&pos(p)!==null&&lead-pos(p)>DIE)kill(p,'behind');
    // the first car through a checkpoint brings everybody who died back, right there
    while(cpAt+1<T.cps.length-1&&lead>=T.cps[cpAt+1]){cpAt++;for(const p of G.players)if(['dead','wait'].includes(p.st)&&!p.off){p.st='race';p.rank=99;p.cp=cpAt;p.rv=T.cps[cpAt];p.rvn=(p.rvn||0)+1;revived[p.id]=time}touch()}
    if(!G.players.some(p=>p.st==='race')||firstDone&&time-firstDone>9||time>40+50*G.leg){for(const p of G.players.filter(p=>p.st==='race').sort((a,b)=>(pos(b)||0)-(pos(a)||0)))finish(p);endRun()}
  }
  if(dirty||now>castAt){dirty=false;castAt=now+1000;net.cast({m:'g',g:G,h:UID,time})}
  if(now>snapAt&&['race','count'].includes(G.phase)){snapAt=now+50;net.cast({m:'s',time,c:cars.filter(Boolean).map(packCar)})}
}
function cast(m){net.cast(m);event(m)}
function onMessage(d,from){if(!d||typeof d!=='object')return;
  if(net.role==='host'){const p=G.players.find(p=>p.id===from);if(d.m==='quit'){const c=net.conns.get(from);c?.off_();return}
    if(d.m==='start'&&(G.phase==='lobby'||G.phase==='podium'))startMatch();
    if(!p)return;
    if(d.m==='name'){p.name=clean(d.name)||'Player';touch()}
    if(d.m==='c'&&Array.isArray(d.c)&&d.c[0]===p.slot)unpackCar(d.c);
    if(d.m==='ev'&&d.slot===p.slot&&['fire','box','boom','bump'].includes(d.e)){d.id??=0;net.cast(d,from);if(from!==UID)event(d)}
    if(d.m==='pick'&&G.phase==='draft'&&picker()===p&&d.turn===G.turn)pick(d.i|0,d.surf,d.flip);
  }else{
    if(d.m==='away'){net.away=!!d.on;return}
    if(d.m==='g'){net.away=false;hostId=d.h;G=d.g;if(d.time!==undefined&&Math.abs(d.time-time)>.4)time=d.time}
    if(d.m==='s'){const e=d.time-time;time+=Math.abs(e)>.4?e:e*.1;for(const c of d.c)if(cars[c[0]]?.ctl!=='me')unpackCar(c)}
    if(d.m==='ev'&&typeof d.e==='string')event(d)}
}
const r2=v=>Math.round(v*100)/100;
function packCar(c){return[c.slot,c.run,r2(c.x),r2(c.y),r2(c.z),r2(c.yaw),r2(c.vx),r2(c.vy),r2(c.vz),c.i,r2(c.rail),r2(c.lat),(c.fell?1:0)|(c.flat?2:0)|(c.air?4:0),r2(c.spin),r2(c.boost),r2(c.big),r2(c.v),r2(c.tesla),r2(c.ghost)]}
function unpackCar(a){if(a.length!==19||a.some(v=>!Number.isFinite(v))||!CARC[a[0]]||a[9]<0)return;const c=cars[a[0]];if(!c||c.ctl)return;const jump=c.run!==a[1];
  [,c.run,c.nx,c.ny,c.nz,c.nyaw,c.vx,c.vy,c.vz,c.i,c.rail,c.lat]=a;c.i=c.i|0;c.fell=a[12]&1;c.flat=a[12]&2;c.air=a[12]&4?1:0;[c.spin,c.boost,c.big,c.v,c.tesla,c.ghost]=a.slice(13);c.at=performance.now();if(jump||Math.hypot(c.nx-c.x,c.nz-c.z)>14)Object.assign(c,{x:c.nx,y:c.ny,z:c.nz,yaw:c.nyaw})}

/* ================= every phone: cars, weapons, events ================= */
let trackKey='',world=null,runSeen='',rvSeen={};
function syncTrack(){const key=JSON.stringify(G.track);if(key===trackKey)return;
  const old=T,oldKeys=world?.keys||[];T=makeSamples(G.track);const keys=G.track.map(p=>p.join());const same=oldKeys.every((k,i)=>k===keys[i]);
  if(!world||!same){if(world){scene.remove(world.g);dispose(world.g)}world={g:new THREE.Group(),keys:[],drop:[]};scene.add(world.g)}
  else{T.haz.forEach((h,i)=>{h.mv=old.haz[i]?.mv;h.lamps=old.haz[i]?.lamps});T.boxes.forEach((b,i)=>b.m=old.boxes[i]?.m)}
  for(let k=world.keys.length;k<keys.length;k++){const g=buildPiece(T,k);g.position.y=k?16:0;world.g.add(g);world.drop.push(g);if(k)noise(300,.12,120)}
  world.keys=keys;trackKey=key}
const dispose=o=>o.traverse(m=>m.geometry?.dispose());
function syncCars(){
  for(let s=0;s<MAXP;s++){const p=G.players.find(p=>p.slot===s),ctl=!p?null:p.id===UID?'me':p.bot&&net.role==='host'?'bot':'';
    if(!p){if(cars[s]){scene.remove(cars[s].g);cars[s]=null}continue}
    let c=cars[s];if(!c){c=cars[s]=newCar(s);c.g=carMesh(s);c.up=new V3(0,1,0);c.g.scale.setScalar(1);scene.add(c.g);c.run=-2}
    if(p.name!==c.name){c.name=p.name;c.tag&&c.g.remove(c.tag);c.tag=nameTag(p.name,CSS[s],p.id===UID);c.g.add(c.tag)}
    c.ctl=ctl;c.p=p}
  me=cars.find(c=>c?.ctl==='me')||null;
  if(!T||!T.cps.length)return;
  const place=(c,s0)=>{const k=[...G.players].sort((a,b)=>a.slot-b.slot).findIndex(p=>p.slot===c.slot);putCar(c,T,s0+13-Math.floor(k/2)*5,k%2?2.6:-2.6,runId(c.p));c.fallT=0;c.flat=0;c.air=0;c.enter=undefined};
  const key=G.phase==='lobby'?'lobby'+G.players.length:G.run+'';
  if(key!==runSeen){runSeen=key;shots.forEach(s=>scene.remove(s.m));shots=[];taken={};rvSeen={};focus=null;
    const s0=G.phase==='lobby'?8:startS();if(G.phase==='lobby'||G.phase==='count'||G.phase==='race')for(const c of cars)if(c){if(c.ctl||c.run!==runId(c.p))place(c,s0)}}
  for(const c of cars)if(c&&c.p.rvn&&rvSeen[c.slot]!==c.p.rvn&&c.p.st==='race'){rvSeen[c.slot]=c.p.rvn;if(c.p.rv){place(c,c.p.rv);c.safe=c.ghost=3;if(c.ctl==='me')say('Back in!','Nobody can push you for 3 seconds',1300)}}
}
function fire(c){const k=c.item;if(!k||c.fell||c.spin>0)return;c.item=0;
  if(k===3){c.boost=2.2;fx('boost',c.x,c.y,c.z);return}if(k===5){c.big=6;fx('boost',c.x,c.y,c.z);return}if(k===8){c.tesla=4.5;fx('zap',c.x,c.y,c.z);return}
  let ts=0,tl=0;if(k===6){ // mortar: lob a shell to where the next car ahead will be, or the nearest one behind
    const o=cars.filter(o=>o&&o!==c&&!o.fell&&o.p.st==='race').sort((a,b)=>(a.i<c.i)-(b.i<c.i)||Math.abs(a.i-c.i)-Math.abs(b.i-c.i))[0];ts=o?o.i+o.v*FLY*.85:c.i+35;tl=o?o.lat*.7:0;if(o&&Math.abs(ts-c.i)<7)ts=c.i+(ts<c.i?-8:8);ts=clamp(ts,1,T.S.length-3)}
  emit({m:'ev',e:'fire',slot:c.slot,k,s:r2(c.i+(k===2?-3.5:3)),lat:r2(c.lat),t:r2(time),ts:r2(ts),tl:r2(tl),id:c.slot+'-'+(++ev)+'-'+G.run,x:r2(c.x),y:r2(c.y),z:r2(c.z)})}
onHit=(c,o,x,z,big)=>{if(!o.p)return;if(o.ctl)takeHit(o,c.slot,x,z,big,time);else emit({m:'ev',e:'bump',slot:c.slot,to:o.slot,x:r2(x),z:r2(z),big:big?1:0})};
function emit(d){event(d);if(net.role==='host')net.cast(d);else net.send(d)}
function event(d){const c=cars[d.slot];
  if(d.e==='fire'&&T){if(d.k===4){fx('wave',d.x,d.y,d.z);for(const o of cars)if(o?.ctl&&o.slot!==d.slot&&!o.fell&&o.safe<=0&&o.rail<0){const dx=o.x-d.x,dz=o.z-d.z,l=Math.hypot(dx,dz)||1;if(l<13)knock(o,dx/l*17,dz/l*17,6,.5)}return}
    if(shots.length>30||![1,2,6,7].includes(d.k))return;const m={1:rocketMesh,2:mineMesh,6:shellMesh,7:gooMesh}[d.k]();scene.add(m);shots.push({k:d.k,slot:d.slot,s:+d.s||0,lat:+d.lat||0,t:+d.t||0,id:d.id,m,s0:+d.s||0,ts:clamp(+d.ts||0,0,T.S.length-3),tl:clamp(+d.tl||0,-7,7),p0:[+d.x||0,+d.y||0,+d.z||0]});noise(d.k===1?500:200,.25,90)}
  if(d.e==='bump'){const o=cars[d.to];if(o?.ctl&&o.slot!==d.slot&&G.phase==='race')takeHit(o,d.slot,clamp(+d.x||0,-40,40),clamp(+d.z||0,-40,40),!!d.big,time)}
  if(d.e==='box')taken[d.b]=time+4;
  if(d.e==='boom'){const i=shots.findIndex(s=>s.id===d.id);if(i>=0){const s=shots[i];fx('boom',s.m.position.x,s.m.position.y,s.m.position.z);scene.remove(s.m);shots.splice(i,1)}}
  if(d.e==='cp'&&c){if(c.ctl==='me'){say('+'+CP_PTS,'Checkpoint '+(d.n|0),1200);noise(700,.25,1400,'square')}else feed(c.name+' +'+CP_PTS)}
  if(d.e==='dead'&&c){fx('boom',c.g.position.x,c.g.position.y,c.g.position.z);if(d.why==='behind'&&c.ctl)c.fell=2;const n=c.ctl==='me'?'You':c.name;feed({fall:n+' fell off',behind:n+(n==='You'?' were':' was')+' left behind',squash:n+' got squashed',left:n+' dropped out'}[d.why]||'')}}
function weapons(dt){
  for(const s of [...shots]){const age=time-s.t,drop=()=>{scene.remove(s.m);shots.splice(shots.indexOf(s),1)};
    if(s.k===6){const F=frameAt(T.S,s.ts),e=F.p.map((v,k)=>v+F.r[k]*s.tl),t=Math.min(1,age/FLY),[ring,ball]=s.m.children;ring.position.set(e[0],e[1]+.15,e[2]);ring.scale.setScalar(1.25-.25*t);ball.position.set(...e.map((v,k)=>lerp(s.p0[k],v,t)));ball.position.y+=1+Math.sin(Math.PI*t)*17;
      if(age>=FLY){fx('boom',...e);fx('boom',...e);for(const c of cars)if(c?.ctl&&!c.fell&&c.safe<=0&&c.p.st==='race'&&c.rail<0&&Math.abs(c.y-e[1])<5){const dx=c.x-e[0],dz=c.z-e[2],l=Math.hypot(dx,dz)||1;if(l<5.8){const f=c.big>0?5:15;knock(c,dx/l*f,dz/l*f,c.big>0?3:9,c.big>0?0:1);c.safe=.8;c.slip=.6}}drop()}continue}
    if(s.k===7){const fly=Math.min(1,age/.55);s.s=Math.min(s.s0+24*fly,T.S.length-3);if(age>9||T.S[Math.round(s.s)].gap){drop();continue}const F=frameAt(T.S,s.s),e=F.p.map((v,k)=>v+F.r[k]*s.lat+F.u[k]*(.1+Math.sin(Math.PI*fly)*2.5));s.m.position.set(...e);s.m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(...F.r).negate(),new V3(...F.u),new V3(...F.f)));const z=fly<1?.35:Math.min(1,(9-age)*1.5);s.m.scale.set(z,fly<1?4:1,z);
      if(fly===1)for(const c of cars)if(c?.ctl&&!c.air&&!c.fell&&c.p.st==='race'&&Math.hypot(c.x-e[0],c.z-e[2])<4.4&&Math.abs(c.y-e[1])<2){if(c.goo<=0)fx('goo',c.x,c.y,c.z);c.goo=.7;c.slip=.5}continue}
if(s.k===1){s.s=s.s0+age*44;const tgt=cars.filter(c=>c&&c.slot!==s.slot&&!c.fell&&c.p.st==='race'&&c.i>s.s-1&&c.i<s.s+40).sort((a,b)=>a.i-b.i)[0];if(tgt)s.lat+=clamp(tgt.lat-s.lat,-9*dt,9*dt)}
    if(s.s>=T.S.length-2||age>(s.k===1?3.5:25)){scene.remove(s.m);shots.splice(shots.indexOf(s),1);continue}
    const F=frameAt(T.S,s.s);s.m.position.set(...F.p.map((v,k)=>v+F.r[k]*s.lat+F.u[k]*(s.k===1?1:.25)));s.m.lookAt(s.m.position.x+F.f[0],s.m.position.y+F.f[1],s.m.position.z+F.f[2]);
    for(const c of cars)if(c?.ctl&&!c.fell&&c.safe<=0&&c.p.st==='race'&&(c.slot!==s.slot||age>1.2)&&Math.hypot(c.x-s.m.position.x,c.z-s.m.position.z)<2.3&&Math.abs(c.y-s.m.position.y)<3){
      if(c.big<=0){c.vx*=.25;c.vz*=.25;if(c.rail>=0){c.v*=.5}else knock(c,(Math.random()-.5)*9,(Math.random()-.5)*9,8,1.2)}c.safe=1;emit({m:'ev',e:'boom',slot:c.slot,id:s.id});break}}
  for(const b of T.boxes){const on=!(taken[b.id]>time);if(b.m){b.m.visible=on;b.m.rotation.y=time*2+b.id}
    if(on&&G.phase==='race')for(const c of cars)if(c?.ctl&&!c.item&&!c.fell&&Math.abs(c.i-b.s)<2.2&&Math.abs(c.lat-b.lat)<2.2&&!c.air){
      const ahead=cars.filter(o=>o&&o.p.st==='race'&&o.i>c.i).length;const bag=ahead?[1,1,6,6,7,7,8,3,5,4]:[2,2,3,4,8,7];c.item=bag[Math.random()*bag.length|0];c.useAt=time+1+Math.random()*3;emit({m:'ev',e:'box',slot:c.slot,b:b.id});if(c.ctl==='me')noise(700,.15,1200,'square');break}}
}

/* ================= scene ================= */
const ren=new THREE.WebGLRenderer({canvas:$('cv'),antialias:true,powerPreference:'high-performance'});ren.shadowMap.enabled=true;ren.shadowMap.type=THREE.PCFShadowMap;
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(55,1,.5,420);scene.background=new THREE.Color(0x4cc4ec);scene.fog=new THREE.Fog(0x4cc4ec,90,300);
scene.add(new THREE.HemisphereLight(0xffffff,0x86b8d8,2));const sun=new THREE.DirectionalLight(0xfff1d6,2.4);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-55,right:55,top:55,bottom:-55,near:10,far:190});sun.shadow.bias=-.0015;sun.shadow.normalBias=.08;scene.add(sun,sun.target);
const clouds=[],toys=[],cg=new THREE.IcosahedronGeometry(1,1);for(let i=0;i<34;i++){const g=new THREE.Group();for(let k=0;k<4;k++){const m=new THREE.Mesh(cg,mat(0xffffff));m.position.set((k-1.5)*5,Math.sin(k*2+i)*1.5,Math.cos(k*3+i)*3);m.scale.set(5+k%2*2,3.4+k%2,5);g.add(m)}g.off=[(i*47%200)-100,(i*29%14),(i*61%230)-60];scene.add(g);clouds.push(g)}
for(let i=0;i<16;i++){const c=CARC[i%6],m=mesh(i%3===0?new THREE.SphereGeometry(5,18,14):i%3===1?new THREE.BoxGeometry(8,8,8):new THREE.CylinderGeometry(4,4,10,18),c);m.castShadow=false;m.off=[(i%2?1:-1)*(34+i*13%34),-14-i*7%12,(i*37%230)-50];m.rotation.set(i,i*2,0);scene.add(m);toys.push(m)}
function nameTag(s,c,mine){const cv=document.createElement('canvas');cv.width=256;cv.height=64;const x=cv.getContext('2d');x.font='800 36px Nunito,sans-serif';const w=Math.min(240,x.measureText(s).width+30);x.fillStyle=mine?'#ffd02e':'#fff';x.strokeStyle='#1c2140';x.lineWidth=5;x.beginPath();x.roundRect(128-w/2,6,w,50,24);x.fill();x.stroke();x.fillStyle='#1c2140';x.textAlign='center';x.fillText(s,128,44,226);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cv),depthTest:false}));sp.material.map.colorSpace=THREE.SRGBColorSpace;sp.scale.set(6.4,1.6,1);sp.position.y=4;sp.renderOrder=5;return sp}
const rocketMesh=()=>{const g=new THREE.Group(),a=mesh(new THREE.CylinderGeometry(.35,.35,1.6,10),0xffffff),b=mesh(new THREE.ConeGeometry(.42,.8,10),0xe3202b);a.rotation.x=b.rotation.x=Math.PI/2;b.position.z=1.2;g.add(a,b);return g};
const FLY=1.5,shellMesh=()=>{const g=new THREE.Group(),ring=new THREE.Group(),flatM=c=>new THREE.MeshBasicMaterial({color:c,side:THREE.DoubleSide});for(const q of [[4.9,5.5],[2.2,2.7],[0,.7]]){const m=new THREE.Mesh(new THREE.RingGeometry(q[0],q[1],32),flatM(0xff2030));m.rotation.x=-Math.PI/2;ring.add(m)}const ball=mesh(new THREE.SphereGeometry(.9,12,10),0x1c2140);ball.add(mesh(new THREE.TorusGeometry(.9,.16,6,16),0xffd02e));g.add(ring,ball);return g};
const gooMesh=()=>{const g=new THREE.Group();for(const [x,z,q] of [[0,0,3.2],[2.6,1,1.5],[-2.4,1.6,1.7],[-1.6,-2.4,1.5],[2,-2,1.6]])g.add(mesh(new THREE.CylinderGeometry(q,q*1.05,.2,18),0x7be02a,x,0,z));for(const [x,z] of [[.8,.6],[-1,-.4],[0,-1.6]])g.add(mesh(new THREE.SphereGeometry(.4,8,6),0xc6ff7a,x,.15,z));return g};
const mineMesh=()=>{const g=new THREE.Group();g.add(mesh(new THREE.CylinderGeometry(.9,1.1,.5,12),0x1c2140),mesh(new THREE.SphereGeometry(.35,10,8),0xff2f3e,0,.4,0));return g};
const parts=[],pg=new THREE.BoxGeometry(.6,.6,.6);
function puff(x,y,z,n,cols,sp){for(let i=0;i<n;i++){let p=parts.length<90?null:parts.shift();if(!p){p=new THREE.Mesh(pg,mat(cols[0]));scene.add(p)}p.material=mat(cols[i%cols.length]);p.position.set(x,y+.5,z);p.v=[(Math.random()-.5)*sp,Math.random()*sp*.7,(Math.random()-.5)*sp];p.life=.8;p.visible=true;parts.push(p)}}
let shake=0;const near=(x,z)=>me?Math.max(.15,1-Math.hypot(x-me.x,z-me.z)/60):.5;
function fx(n,x,y,z){const v=near(x,z);
  if(n==='bump'){puff(x,y,z,5,[0xffffff,0xffd02e],9);noise(170,.1*v,60);shake=Math.max(shake,.25*v)}
  else if(n==='bonk'||n==='boom'||n==='squash'){puff(x,y,z,16,[0xffd02e,0xff6a13,0xffffff],18);noise(110,.3*v,35,'sawtooth');shake=Math.max(shake,.8*v)}
  else if(n==='wave'){puff(x,y,z,24,[0x3df0ff,0xffffff],34);noise(90,.3*v,400,'sine')}
  else if(n==='zap'){puff(x,y,z,12,[0x3df0ff,0xffffff,0xfff36b],14);noise(1400,.22*v,90,'sawtooth')}
  else if(n==='goo'){puff(x,y,z,7,[0x7be02a],8);noise(240,.2*v,70,'sine')}
  else if(n==='boost')noise(200,.15*v,900,'sawtooth');else if(n==='land')puff(x,y,z,6,[0xffffff],8);else if(n==='fall')noise(600,.2*v,80,'sine')}
/* sound */
let ac,eng;const noise=(f,vol,to=f,type='triangle')=>{if(!ac)return;safe(()=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+.28);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+.3);o.connect(g).connect(ac.destination);o.start();o.stop(t+.32)})};
addEventListener('pointerup',()=>safe(()=>{if(!ac){ac=new(window.AudioContext||webkitAudioContext)();const o=ac.createOscillator(),l=ac.createBiquadFilter(),g=ac.createGain();o.type='sawtooth';l.frequency.value=420;g.gain.value=0;o.connect(l).connect(g).connect(ac.destination);o.start();eng={o,g}}ac.resume()}));

function drawCars(dt,now){
  for(const c of cars)if(c){
    if(!c.ctl&&c.at){const age=Math.min(.25,(now-c.at)/1000);let x=c.nx+c.vx*age,y=c.ny+(c.air?c.vy*age:0),z=c.nz+c.vz*age;
      if(c.rail>=0&&T){const F=frameAt(T.S,c.rail+c.v*age);[x,y,z]=F.p.map((v,k)=>v+F.r[k]*c.lat)}
      const k=1-Math.exp(-14*dt);c.x+=(x-c.x)*k;c.y+=(y-c.y)*k;c.z+=(z-c.z)*k;c.yaw+=Math.atan2(Math.sin(c.nyaw-c.yaw),Math.cos(c.nyaw-c.yaw))*k}
    const racing=['race','count'].includes(G.phase),g=c.g;g.visible=c.fell!==2&&!(racing&&c.p.st==='dead'&&!c.fell&&!c.flat)&&!(G.phase==='draft')||!!c.flat&&racing;
    if(c.ghost>0&&!c.fell&&(now/110|0)%2)g.visible=false;
    let up=[0,1,0],f=[Math.sin(c.yaw),0,Math.cos(c.yaw)];
    if(T&&c.rail>=0){const F=frameAt(T.S,c.rail);up=F.u;f=F.f}else if(T&&!c.air&&!c.fell&&T.S[c.i])up=T.S[c.i].u;
    c.up.lerp(new V3(...up),1-Math.exp(-(c.rail>=0?60:12)*dt)).normalize();
    const F=new V3(...f);F.addScaledVector(c.up,-F.dot(c.up)).normalize();const L=new V3().crossVectors(c.up,F);
    g.position.set(c.x,c.y,c.z);g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(L,c.up,F));
    if(c.spin>0)g.rotateY(now/70);if(c.fell)g.rotateX((c.fallT||0)*3);
    const s=c.big>0?1.7:1;g.scale.x+=(s-g.scale.x)*.2;g.scale.z=g.scale.x;g.scale.y=c.flat?.12:g.scale.x;
    if(c.tesla>0&&!c.fell){if(!c.arc){c.arc=new THREE.Group();const coil=mesh(new THREE.CylinderGeometry(.12,.3,1.6,8),0xb8c4e8,0,2.4,-.3);coil.add(mesh(new THREE.TorusGeometry(.45,.18,8,16).rotateX(Math.PI/2),0x3df0ff,0,.8,0));c.bolts=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xeaffff}));const ring=new THREE.Mesh(new THREE.RingGeometry(7.1,7.5,40),new THREE.MeshBasicMaterial({color:0x3df0ff,side:THREE.DoubleSide,transparent:true,opacity:.8}));ring.rotation.x=-Math.PI/2;ring.position.y=.15;c.arc.add(coil,c.bolts,ring);g.add(c.arc)}
      const q=[];for(let b=0;b<7;b++){const a=Math.random()*7,l=3+Math.random()*4.5;let o=[0,3.2,-.3];for(let k=1;k<=4;k++){const t=k/4,e=[Math.cos(a)*l*t+(Math.random()-.5),3.2*(1-t)+.2+Math.random()*.6,Math.sin(a)*l*t+(Math.random()-.5)];q.push(...o,...e);o=e}}c.bolts.geometry.setAttribute('position',new THREE.Float32BufferAttribute(q,3));c.bolts.frustumCulled=false}
    if(c.arc)c.arc.visible=c.tesla>0;
    for(const w of g.wheels)w.rotation.x+=c.v*dt*2;if(c.boost>0&&g.visible&&Math.random()<.5)puff(c.x-f[0]*2,c.y,c.z-f[2]*2,1,[0xff6a13,0xffd02e],5)}
}
/* camera: one shared view for everybody, steered by whoever is in front */
let focus=null,camDir=null;
function camera(dt,now){
  if(!T)return;const S=T.S;let p,th,dist=22,hgt=16.5,ahead=10,snap=!focus;
  if(G.phase==='lobby'){const a=now/5000,c=S[18];cam.position.set(c.x+Math.sin(a)*24,15,c.z+Math.cos(a)*24);cam.lookAt(c.x,0,c.z);focus=null;sun.target.position.set(c.x,0,c.z);sun.position.set(c.x+30,60,c.z-20);return}
  if(G.phase==='draft'||G.phase==='podium'&&!cars.some(c=>c&&!c.fell)){const e=ghost?.end||T.end,last=S[Math.max(0,S.length-22)];p=[(e.x+last.x)/2,(e.y+last.y)/2,(e.z+last.z)/2];th=last.th;dist=46;hgt=38;ahead=0}
  else{const goal=goalOf(),live=cars.filter(c=>c&&(c.p.st!=='dead')&&c.fell!==2&&c.run===runId(c.p));let s=live.length?Math.max(...live.map(c=>Math.min(c.rail>=0?c.rail:c.i+(c.along||0),goal+14))):focusS;
    focusS=s;const q=clamp(s-9,0,S.length-1),F=frameAt(S,q);p=F.p.slice();if(S[q|0].loop!==undefined)p[1]=lerp(p[1],S[q|0].y,.5);let sx=0,sz=0;for(let k=-14;k<=22;k+=4){const o=S[clamp(Math.round(s+k),0,S.length-1)];sx+=Math.sin(o.th);sz+=Math.cos(o.th)}th=Math.atan2(sx,sz)}
  if(snap){focus=p.slice();camDir=th}
  const k=1-Math.exp(-5*dt);for(let i=0;i<3;i++)focus[i]+=(p[i]-focus[i])*k;camDir+=(th-camDir)*(1-Math.exp(-2.2*dt));
  camera.d=lerp(camera.d||dist,dist,k*.6);camera.h=lerp(camera.h||hgt,hgt,k*.6);camera.a=lerp(camera.a??ahead,ahead,k*.6);
  const sx=Math.sin(camDir),sz=Math.cos(camDir),[x,y,z]=focus,j=calm?0:shake;shake*=Math.exp(-7*dt);
  cam.position.set(x-sx*camera.d+(Math.random()-.5)*j,y+camera.h+(Math.random()-.5)*j,z-sz*camera.d);cam.lookAt(x+sx*camera.a,y,z+sz*camera.a);
  sun.target.position.set(x+sx*10,y,z+sz*10);sun.position.set(x+34,y+80,z-24);
  const lay=(o,range)=>{const f=o.off;let dz=((f[2]-z)%range+range)%range-70;const dx=((f[0]-x)%200+300)%200-100;return[dx,dz]};
  for(const c of clouds){const [dx,dz]=lay(c,230);c.position.set(x+dx,T.minY-36+c.off[1]*.7,z+dz)}
  for(const c of toys){const [dx,dz]=lay(c,230);c.position.set(x+(dx<0?-32:32)+dx*.7,T.minY+c.off[1],z+dz);c.rotation.y+=dt*.2}
}
let focusS=0;const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const app=$('app');let VW=1,VH=1;
function resize(){if(document.activeElement===$('nick')&&VW>1)return;app.classList.toggle('turned',innerHeight>innerWidth);const w=VW=app.clientWidth,h=VH=app.clientHeight;ren.setPixelRatio(Math.min(devicePixelRatio||1,window.LOWRES||1.75));ren.setSize(w,h,false);cam.aspect=w/h;cam.fov=50;cam.updateProjectionMatrix()}
addEventListener('resize',resize);$('nick').addEventListener('blur',()=>setTimeout(resize,300));resize();
let viewShift=0;function shiftView(dt){const want=app.classList.contains('panel')?Math.min(VW*.5,470)/2:0;viewShift+=(want-viewShift)*(1-Math.exp(-6*dt));cam.setViewOffset(VW,VH,viewShift,0,VW,VH)} // keep the action beside the menu, not under it

/* no zooming: iPhones ignore user-scalable=no, so stop the gestures themselves */
const stop=e=>{if(e.cancelable)e.preventDefault()},hard={passive:false,capture:true};
for(const n of ['gesturestart','gesturechange','gestureend','dblclick'])document.addEventListener(n,stop,hard);
document.addEventListener('touchstart',e=>{if(e.touches.length>1)stop(e)},hard);
document.addEventListener('touchmove',e=>{if(e.touches.length>1||e.target!==$('nick'))stop(e)},hard);
let tapAt=0;document.addEventListener('touchend',e=>{const t=performance.now();if(t-tapAt<350&&!e.target.closest('button,input'))stop(e);tapAt=t},hard);
document.addEventListener('wheel',e=>{if(e.ctrlKey)stop(e)},hard);

/* ================= buttons ================= */
const held=new Map(),keys={},KEY={ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r',ArrowUp:'g',KeyW:'g',ArrowDown:'b',KeyS:'b',Space:'i'};
const pad=(e,down)=>{const b=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('#pads button'),k=b?.dataset.k,o=held.get(e.pointerId);if(!down&&o===undefined)return;if(k!==o&&k==='i'&&me)fire(me);held.set(e.pointerId,k||null);lit()};
const lit=()=>{const on=new Set(held.values());document.querySelectorAll('#pads button').forEach(b=>b.classList.toggle('on',on.has(b.dataset.k)))};
$('pads').addEventListener('pointerdown',e=>{e.preventDefault();safe(()=>e.target.releasePointerCapture(e.pointerId));pad(e,true)});addEventListener('pointermove',e=>pad(e,false));
for(const n of ['pointerup','pointercancel'])addEventListener(n,e=>{held.delete(e.pointerId);lit()});
addEventListener('keydown',e=>{if(e.target===$('nick')){if(e.key==='Enter')e.target.blur();return}const k=KEY[e.code];if(!k||!['race','count'].includes(G.phase))return;e.preventDefault();if(k==='i'&&!e.repeat&&me)fire(me);keys[k]=1});addEventListener('keyup',e=>{const k=KEY[e.code];if(k)keys[k]=0});
addEventListener('blur',()=>{held.clear();for(const k in keys)keys[k]=0;lit()});addEventListener('contextmenu',e=>e.preventDefault());
const input=()=>{const on=new Set(held.values()),v=k=>keys[k]||on.has(k)?1:0;return{st:v('l')-v('r'),g:v('g'),b:v('b')}};

/* ================= screens ================= */
let bigT=0,feedT=0;const put=(e,v)=>{if(e.textContent!==v)e.textContent=v};
function say(a,b='',ms=1500){const e=$('big');e.textContent=a;if(b){const s=document.createElement('small');s.textContent=b;e.append(s)}bigT=performance.now()+ms}
let feedMsg='';function feed(s){feedMsg=s;feedT=performance.now()+2200}
$('nick').value=nick;$('nick').oninput=e=>{nick=clean(e.target.value)||'Player';safe(()=>localStorage.shoveName=nick);net.send({m:'name',name:nick})};
$('start').onclick=()=>net.send({m:'start'});
$('copy').onclick=async()=>{const u=location.href;try{await navigator.clipboard.writeText(u);put($('copy'),'Copied')}catch{put($('status'),u)}setTimeout(()=>put($('copy'),'Copy link'),1500)};
let sel={i:0,surf:'classic',flip:0},ghost=null,draftKey='',ghostKey='';const ICON={};
$('styles').innerHTML=Object.entries(SURF).map(([k,s])=>`<button data-s="${k}" style="--c:${s.css}"><i></i>${s.n}</button>`).join('');
$('styles').onclick=e=>{const b=e.target.closest('button');if(b)sel.surf=b.dataset.s};
$('pot').onclick=e=>{const b=e.target.closest('button');if(b)sel.i=+b.dataset.i};$('flip').onclick=()=>{sel.flip=1-sel.flip};
$('place').onclick=()=>{$('place').disabled=true;net.send({m:'pick',i:sel.i,surf:sel.surf,flip:sel.flip,turn:G.turn})};
function draftUI(){
  const my=G.phase==='draft'&&picker()?.id===UID,key=G.phase+G.turn+G.pot.join()+my+G.leg;
  if(key!==draftKey){draftKey=key;if(G.phase==='draft'){sel={i:0,surf:'classic',flip:0};$('place').disabled=!my;$('pot').innerHTML=G.pot.map((s,i)=>PIECES[s]?`<button data-i="${i}">${ICON[s]??=icon(s)}${PIECES[s].n}</button>`:'').join('');if(my)noise(500,.15,1000,'square')}}
  let gk='';if(my&&G.pot[sel.i]){if(!flipOk(G.track,G.pot[sel.i],sel.flip))sel.flip=1-sel.flip;gk=G.pot[sel.i]+sel.surf+sel.flip+G.turn+G.leg}
  if(gk!==ghostKey){ghostKey=gk;if(ghost){scene.remove(ghost.g);dispose(ghost.g);ghost=null}if(gk){const t=makeSamples([...G.track,[G.pot[sel.i],sel.surf,sel.flip]]);ghost={g:buildPiece(t,G.track.length),end:t.end};scene.add(ghost.g)}}
  if(ghost)ghost.g.position.y=calm?0:.5+Math.sin(performance.now()/200)*.5;
  if(G.phase!=='draft')return;const p=picker();
  put($('turn'),(my?'Your turn! Pick a piece and style':(p?.name||'…')+' is picking')+', '+Math.ceil(G.t/1000)+' s');
  $('pot').querySelectorAll('button').forEach((b,i)=>{b.classList.toggle('sel',my&&i===sel.i);b.disabled=!my});$('styles').querySelectorAll('button').forEach(b=>{b.classList.toggle('sel',my&&b.dataset.s===sel.surf);b.disabled=!my});$('flip').disabled=!my;if(!my)$('place').disabled=true;
}
let lastPhase='',lastSec=0,uiAt=0;
function ui(now){
  const ph=G.phase,sec=Math.ceil(G.t/1000);
  if(ph!==lastPhase){const was=lastPhase;lastPhase=ph;uiAt=0;$('nick').blur();
    if(ph==='race'&&was==='count'){say('Go!','',700);noise(500,.3,1000,'square')}if(ph==='count')lastSec=9;
    if(ph==='draft')say('Build!',G.leg>1?'Fastest picks first':'Add the road to checkpoint 1',1600);
    if(ph==='result'||ph==='podium'){const w=[...G.players].sort((a,b)=>ph==='podium'?b.pts-a.pts||a.rank-b.rank:a.rank-b.rank)[0],any=ph==='podium'||w?.st==='done',m=w?.id===UID;const got=mineP()?.gain||0;say(ph==='podium'?(m?'You are nr 1!':w.name+' is nr 1!'):!any?'Everybody crashed!':m?'You were fastest!':w.name+' was fastest',ph==='podium'?'with '+w.pts+' points':'You got '+got+' points',ph==='podium'?1e9:3600);noise(600,.25,1200,'square')}
    if(was==='podium'||was==='lobby')if(ph==='draft'){}}
  if(ph==='count'&&sec!==lastSec&&sec<=3&&sec>0){lastSec=sec;say(''+sec,G.leg>=LEGS?'Last race!':G.leg>1?'From the start, through '+G.leg+' checkpoints':'Race to the checkpoint',1100);noise(400,.2,400,'square')}
  if(now>bigT&&$('big').textContent&&net.role!=='wait')$('big').textContent='';
  draftUI();if(now<uiAt)return;uiAt=now+120;
  const racing=ph==='race'||ph==='count',inRace=racing&&me&&me.p.st==='race'&&!me.fell;$('lobby').hidden=!(ph==='lobby'||ph==='podium');document.querySelector('h1').hidden=ph!=='lobby';app.classList.toggle('panel',['lobby','podium','draft'].includes(ph));$('draft').hidden=ph!=='draft';$('pads').hidden=!inRace;
  if(!inRace&&held.size)held.clear();
  const it=$('item');it.classList.toggle('none',!me?.item);put(it.firstChild,ITEMS[me?.item||0]);
  $('warn').hidden=!(inRace&&ph==='race'&&focusS-me.i>DIE*.55);
  const bd=$('board'),rows=ph==='race'?[...G.players].sort((a,b)=>(a.st==='done'?a.rank-900:a.st==='dead'?900:-(cars[a.slot]?.i||0))-(b.st==='done'?b.rank-900:b.st==='dead'?900:-(cars[b.slot]?.i||0))):[...G.players].sort((a,b)=>b.pts-a.pts);
  while(bd.children.length>rows.length)bd.lastChild.remove();while(bd.children.length<rows.length){const li=document.createElement('li');li.append(document.createElement('span'),document.createElement('b'));bd.append(li)}
  rows.forEach((p,i)=>{const li=bd.children[i];li.style.setProperty('--c',CSS[p.slot]);li.className=racing&&p.st==='dead'?'dead':'';put(li.firstChild,p.name+(p.id===UID?' (you)':''));put(li.lastChild,ph==='lobby'?'':''+p.pts)});
  put($('ver'),'Version 7'+(crash?', error: '+crash:'')+(net.drops?', reconnected '+net.drops+'× ('+net.why+')':net.why?' ('+net.why+')':''));
  const human=G.players.filter(p=>!p.bot).length;
  put($('info'),net.role==='wait'&&ph!=='lobby'?'Reconnecting…':net.away?'Host is away for a moment…':G.hold>0?'Back in a second…':net.weak?'Weak signal…':now<feedT?feedMsg:ph==='lobby'?'':ph==='podium'?'Final result':(ph==='draft'?'Build ':'Race ')+G.leg+' of '+LEGS);
  $('start').disabled=net.role==='wait';put($('start'),ph==='podium'?'Play again':'Start');
  if(!$('status').textContent.startsWith('http'))put($('status'),net.role==='wait'?'Connecting…':!mineP()?'All 6 seats are taken, you are watching':!net.online?'No connection to other players, bots will race you':human<2?'Send your friends the link. Alone, you race 3 bots.':human+' of 6 players here. Anyone can start.');
}

/* ================= loop ================= */
let last=performance.now(),acc=0,sendAt=0;
function step(dt){
  if(G.hold>0||net.role==='wait'||net.away)return; // everybody waits together while the game changes hands
  time+=dt;if(!T)return;const race=G.phase==='race',all=cars.filter(c=>c&&c.p.st==='race'&&c.run===runId(c.p));
  for(const c of cars)if(c?.ctl){const on=c.p.st==='race'||c.fell===1;
    if(race&&on&&c.run===runId(c.p)){const inp=c.ctl==='me'?input():botInput(c,T,time);stepCar(c,inp,T,time,dt,all,fx);if(c.ctl==='bot'&&c.item&&time>c.useAt)fire(c)}
    else if(race&&c.p.st==='done'||G.phase==='result'&&c.p.st==='done')stepCar(c,{st:0,g:0,b:c.v>.5?1:0},T,time,dt,[],()=>{})}
  if(race||G.phase==='count')weapons(dt)}
let crash='';
function frame(){requestAnimationFrame(frame);try{play()}catch(e){if(!crash)console.error(e);crash=String(e?.message||e).slice(0,80);acc=0}} // one bad frame must never stop the game
function play(){const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now;
  if(net.role==='host')hostStep(dt,now);else if(G.hold>0)G.hold=Math.max(0,G.hold-dt*1000);else if(G.t>0&&net.role==='client'&&!net.away)G.t=Math.max(0,G.t-dt*1000);
  syncTrack();syncCars();acc+=dt;while(acc>=1/60){step(1/60);acc-=1/60}
  if(net.role==='client'&&me&&now>sendAt&&['race','count'].includes(G.phase)&&me.run===runId(me.p)){sendAt=now+50;net.send({m:'c',c:packCar(me)})}
  for(const g of world.drop)g.position.y+=(0-g.position.y)*(1-Math.exp(-7*dt));
  moveHazards(T,time);drawCars(dt,now);
  for(const p of parts)if(p.visible){p.life-=dt;p.v[1]-=22*dt;p.position.x+=p.v[0]*dt;p.position.y+=p.v[1]*dt;p.position.z+=p.v[2]*dt;p.rotation.x+=dt*9;p.scale.setScalar(Math.max(.01,p.life));if(p.life<=0)p.visible=false}
  camera(dt,now);shiftView(dt);if(eng){const on=G.phase==='race'&&me&&me.p.st==='race'&&!me.fell;eng.o.frequency.setTargetAtTime(55+Math.abs(me?.v||0)*5,ac.currentTime,.05);eng.g.gain.setTargetAtTime(on?.035:0,ac.currentTime,.1)}
  ui(now);ren.render(scene,cam)}
findGame();requestAnimationFrame(frame);
