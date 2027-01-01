// Phones talk to each other directly (WebRTC). The first one to open the link hosts; if it leaves, another takes over
// and the race goes on. Short hiccups (a glance at a message, a frozen second, weak signal) must never end a connection.
const hash=s=>{let h=5381;for(const c of s)h=(h*33^c.charCodeAt(0))>>>0;return h.toString(36)};
// the version is part of the room name: phones on different versions never meet
const ROOM='shoveroad-'+hash(location.host+location.pathname.replace(/index\.html$/,''))+'-'+(location.hash.slice(1).replace(/[^a-z0-9]/gi,'')||'main')+'-v6-',SLOTS=3;
const QUIET=9000,AWAY=5000,PAGE=Math.random().toString(36).slice(2);
const net={role:'wait',peer:null,conn:null,conns:new Map(),online:false,last:0,slot:-1,hostSlot:-1,weak:false,drops:0,why:'',
  send(m){if(this.role==='host')onMessage(m,UID);else if(this.conn?.open)this.conn.send(m)},
  cast(m,not){for(const [id,c] of this.conns)if(id!==not&&c.open)c.send(m)},
  close(){const cs=[...this.conns.values()];this.conns.clear();for(const c of cs)safe(()=>c.close());const p=this.peer;this.peer=this.conn=null;safe(()=>p?.destroy())}};
const newPeer=id=>new Peer(id,{debug:0,...(window.PEER_OPTS||{})});
let probing=0;
function findGame(skip=-1,tries=0){ // look for a running game first, host one only if there is none
  const my=++probing;net.role='wait';net.close();if(typeof Peer==='undefined')return goSolo('no library');
  let done=false,tm;const miss=new Set(skip>=0?[skip]:[]),peer=newPeer();net.peer=peer;
  const over=f=>{if(done||my!==probing)return;done=true;clearTimeout(tm);f()};
  const claim=()=>over(()=>{const k=[0,1,2].find(k=>miss.has(k)&&k!==skip);net.close();k===undefined?setTimeout(()=>my===probing&&findGame(),1200):hostAt(k,my)});
  const noServer=()=>over(()=>tries<1?findGame(skip,tries+1):goSolo('matchmaking server not reachable'));
  tm=setTimeout(noServer,9000);
  peer.on('open',()=>{if(done)return;clearTimeout(tm);tm=setTimeout(claim,6000);for(let k=0;k<SLOTS;k++){if(k===skip)continue;const c=peer.connect(ROOM+k,{serialization:'json',reliable:true});
    c.on('open',()=>{if(done)return c.close();c.send({m:'hi',id:UID,name:nick,page:PAGE});c.once('data',d=>{if(done)return c.close();over(()=>{net.hostSlot=k;joinVia(c,d)})})})}});
  peer.on('error',e=>{if(e.type==='peer-unavailable'){miss.add(+String(e.message).slice(-1));if(miss.size===SLOTS)claim()}else if(!peer.open)noServer()});
}
function joinVia(c,first){net.role='client';net.conn=c;net.online=true;net.last=performance.now();net.weak=false;
  const gone=why=>{if(net.conn!==c)return;net.conn=null;lostHost(why)};
  const got=d=>{net.last=performance.now();net.weak=false;if(d?.m==='bye')return gone('host left');
    if(d?.m==='newid'){UID=Math.random().toString(36).slice(2,12);safe(()=>sessionStorage.uid=UID);c.send({m:'hi',id:UID,name:nick,page:PAGE});return}
    onMessage(d,'host')};
  c.on('data',got);c.on('close',()=>gone('connection closed'));c.on('error',()=>gone('connection error'));net.gone=gone;got(first)}
function hostAt(k,my){const peer=newPeer(ROOM+k);net.peer=peer;let up=false;const tm=setTimeout(()=>{if(!up&&my===probing)goSolo('matchmaking server not reachable')},9000);
  peer.on('open',()=>{if(my!==probing)return peer.destroy();if(up)return;up=true;clearTimeout(tm);net.slot=k;net.online=true;becomeHost()});
  peer.on('connection',c=>{let id=null;c.seen=performance.now();c.on('data',d=>{c.seen=performance.now();
      if(d?.m==='hi'){const want=String(d.id).slice(0,20),old=net.conns.get(want);
        if(want===UID||old&&old!==c&&old.open&&old.page!==d.page&&c.seen-old.seen<3000)return c.send({m:'newid'}); // same page opened twice: two players, not one
        id=want;c.page=d.page;net.conns.set(id,c);if(old&&old!==c)safe(()=>old.close());joined(id,d.name);return}
      if(id)onMessage(d,id)});
    const off=()=>{if(id&&net.conns.get(id)===c){net.conns.delete(id);left(id)}};c.on('close',off);c.on('error',off);c.off_=off});
  // losing the matchmaking server does not touch a running game; just sign in again so late friends can join
  peer.on('disconnected',()=>{if(net.peer===peer&&!peer.destroyed)setTimeout(()=>safe(()=>{if(net.peer===peer&&peer.disconnected&&!peer.destroyed)peer.reconnect()}),2000)});
  peer.on('error',e=>{if(up||my!==probing||e.type==='peer-unavailable')return;clearTimeout(tm);net.close();if(e.type==='unavailable-id')setTimeout(()=>my===probing&&findGame(),300+Math.random()*700);else goSolo('matchmaking: '+e.type)})}
function goSolo(why){probing++;net.close();net.online=false;net.slot=-1;net.why=why||'';if(net.role!=='host')becomeHost()}
function lostHost(why){net.role='wait';net.drops++;net.why=why;const gone=hostId,r=Math.max(0,G.players.filter(p=>!p.bot&&!p.off&&p.id!==gone).findIndex(p=>p.id===UID)),my=++probing;
  setTimeout(()=>{if(my===probing&&!document.hidden)findGame(net.hostSlot)},50+r*1100)}
let tick=performance.now();
setInterval(()=>{const t=performance.now(),slept=t-tick>2500;tick=t;if(document.hidden)return;
  // this phone itself was frozen: nobody else is to blame, so start counting afresh
  if(slept){net.last=t;for(const c of net.conns.values())c.seen=t}
  if(net.role==='client'){if(net.conn?.open)net.conn.send({m:'ping'});net.weak=t-net.last>2500;if(t-net.last>(net.away?AWAY:QUIET))net.gone(net.away?'host left the app':'no signal from host')}
  if(net.role==='host')for(const c of [...net.conns.values()])if(t-c.seen>QUIET+5000){c.off_();safe(()=>c.close())}
},1000);
setInterval(()=>{ // alone: quietly look whether the others are somewhere else, without disturbing the screen
  if(document.hidden||net.role!=='host'||net.conns.size||!['lobby','podium'].includes(G.phase))return;const my=probing;
  if(!net.online){if(typeof Peer==='undefined')return;const p=newPeer();const end=()=>safe(()=>p.destroy());p.on('open',()=>{end();if(my===probing&&net.role==='host'&&['lobby','podium'].includes(G.phase))findGame()});p.on('error',end);setTimeout(end,9000);return}
  if(net.slot>0&&net.peer?.open)for(let k=0;k<net.slot;k++){const p=net.peer,c=p.connect(ROOM+k,{serialization:'json'});c.on('open',()=>{c.close();if(net.peer===p&&!net.conns.size&&G.phase!=='draft')findGame()})}
},12000);
/* leaving the app for a moment keeps the connection; only a longer absence of the host hands the game over */
let hidAt=0,wake=null;const stayAwake=()=>safe(()=>navigator.wakeLock?.request('screen').then(w=>wake=w,()=>{}));
document.addEventListener('visibilitychange',()=>{const t=performance.now();
  if(document.hidden){hidAt=t;if(net.role==='host')net.cast({m:'away',on:1});return}
  tick=t;stayAwake();const gone=t-hidAt;net.last=t;for(const c of net.conns.values())c.seen=t;
  if(net.role==='host'){if(net.conns.size&&gone<AWAY-1000)net.cast({m:'away',on:0});else if(net.online)findGame()}
  else if(net.role==='wait')findGame();else if(!net.conn?.open)net.gone('connection closed')});
addEventListener('pointerup',()=>{if(!wake||wake.released)stayAwake()});
addEventListener('pagehide',()=>{if(net.role==='host')net.cast({m:'bye'});else if(net.conn?.open)net.conn.send({m:'quit'})});
