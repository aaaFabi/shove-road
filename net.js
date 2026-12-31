// Phones talk to each other directly (WebRTC). The first one to open the link hosts; if it leaves, another takes over.
const hash=s=>{let h=5381;for(const c of s)h=(h*33^c.charCodeAt(0))>>>0;return h.toString(36)};
// the version is part of the room name: phones on different versions never meet
const ROOM='shoveroad-'+hash(location.host+location.pathname.replace(/index\.html$/,''))+'-'+(location.hash.slice(1).replace(/[^a-z0-9]/gi,'')||'main')+'-v5-',SLOTS=3;
const net={role:'wait',peer:null,conn:null,conns:new Map(),online:false,last:0,slot:-1,tries:0,
  send(m){if(this.role==='host')onMessage(m,UID);else if(this.conn?.open)this.conn.send(m)},
  cast(m,not){for(const [id,c] of this.conns)if(id!==not&&c.open)c.send(m)},
  close(){for(const c of this.conns.values())try{c.close()}catch{}this.conns.clear();const p=this.peer;this.peer=this.conn=null;try{p?.destroy()}catch{}}};
const newPeer=id=>new Peer(id,{debug:0,...(window.PEER_OPTS||{})});
let probing=0;
function findGame(){ // look for a running game first, host one only if there is none
  const my=++probing;net.role='wait';net.close();if(typeof Peer==='undefined')return goSolo();
  let done=false;const miss=new Set(),peer=newPeer();net.peer=peer;
  const over=f=>{if(done||my!==probing)return;done=true;clearTimeout(tm);f()};
  const claim=()=>over(()=>{const k=[0,1,2].find(k=>miss.has(k));net.close();k===undefined?setTimeout(findGame,1500):hostAt(k,my)});
  const tm=setTimeout(()=>peer.open?claim():over(goSolo),7000);
  peer.on('open',()=>{for(let k=0;k<SLOTS;k++){const c=peer.connect(ROOM+k,{serialization:'json',reliable:true});
    c.on('open',()=>{if(done)return c.close();c.send({m:'hi',id:UID,name:nick});c.once('data',d=>{if(done)return c.close();over(()=>joinVia(c,d))})})}});
  peer.on('error',e=>{if(e.type==='peer-unavailable'){const k=+String(e.message).slice(-1);miss.add(k);if(miss.size===SLOTS)claim()}else if(!peer.open)over(goSolo)});
}
function joinVia(c,first){net.role='client';net.conn=c;net.online=true;net.last=performance.now();net.tries=0;
  const gone=()=>{if(net.conn===c){net.conn=null;lostHost()}};
  c.on('data',d=>{net.last=performance.now();if(d.m==='bye')return gone();onMessage(d,'host')});c.on('close',gone);c.on('error',gone);net.gone=gone;onMessage(first,'host')}
function hostAt(k,my){const peer=newPeer(ROOM+k);net.peer=peer;let up=false;
  peer.on('open',()=>{if(my!==probing)return peer.destroy();if(up)return;up=true;net.slot=k;net.online=true;becomeHost()});
  peer.on('connection',c=>{let id=null;c.on('data',d=>{if(d?.m==='hi'){id=String(d.id).slice(0,20);const old=net.conns.get(id);net.conns.set(id,c);if(old&&old!==c)old.close();c.seen=performance.now();joined(id,d.name);return}
      if(id){c.seen=performance.now();onMessage(d,id)}});
    const off=()=>{if(id&&net.conns.get(id)===c){net.conns.delete(id);left(id)}};c.on('close',off);c.on('error',off);c.off_=off});
  peer.on('disconnected',()=>{if(net.peer===peer&&!peer.destroyed)setTimeout(()=>{try{if(net.peer===peer&&peer.disconnected)peer.reconnect()}catch{}},1500)});
  peer.on('error',e=>{if(up||my!==probing||e.type==='peer-unavailable')return;net.close();if(e.type==='unavailable-id')setTimeout(findGame,300+Math.random()*900);else goSolo()})}
function goSolo(){net.close();net.online=false;net.slot=-1;becomeHost()}
function lostHost(){net.role='wait';const r=Math.max(0,G.players.filter(p=>!p.bot&&p.id!==hostId).findIndex(p=>p.id===UID));say('Reconnecting…');setTimeout(()=>{if(net.role==='wait')findGame()},200+r*900)}
setInterval(()=>{const t=performance.now();if(document.hidden)return;
  if(net.role==='client'){net.conn?.open&&net.conn.send({m:'ping'});if(t-net.last>5000)net.gone()}
  if(net.role==='host')for(const c of [...net.conns.values()])if(t-c.seen>6000){c.off_();c.close()}
},1000);
setInterval(()=>{ // two lone hosts can only happen after a dropout: the higher one moves over
  if(document.hidden||net.role!=='host'||net.conns.size||!['lobby','podium'].includes(G.phase))return;
  if(!net.online){net.slot=-1;return findGame()}
  if(net.slot>0&&net.peer?.open)for(let k=0;k<net.slot;k++){const p=net.peer,c=p.connect(ROOM+k,{serialization:'json'});c.on('open',()=>{c.close();if(net.peer===p&&!net.conns.size)findGame()})}
},15000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(net.role==='host')net.cast({m:'bye'});else net.conn?.open&&net.conn.send({m:'quit'});probing++;const w=net.role;setTimeout(()=>{if(document.hidden){net.role='wait';net.close()}},w==='host'?150:0)}else{setTimeout(findGame,200)}});
addEventListener('pagehide',()=>{if(net.role==='host')net.cast({m:'bye'});else net.conn?.open&&net.conn.send({m:'quit'})});
