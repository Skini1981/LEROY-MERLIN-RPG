import * as THREE from "three";

// Leroy Merlin RPG 0.2 — hybrydowy market, kamera third-person
const root = document.getElementById("game");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9eaaa9);
scene.fog = new THREE.Fog(0x9eaaa9, 28, 72);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .1, 120);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
root.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x5b6258, 2.0));
const sun = new THREE.DirectionalLight(0xfff0d7, 2.4); sun.position.set(-12, 24, 14); sun.castShadow = true;
sun.shadow.mapSize.set(1536,1536); sun.shadow.camera.left=-28; sun.shadow.camera.right=28; sun.shadow.camera.top=25; sun.shadow.camera.bottom=-25; scene.add(sun);
const mat=(c,r=.82,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const M={floor:mat(0x858d89),wall:mat(0xd0d4cf),dark:mat(0x46545a,.65,.15),shelf:mat(0x66747a,.6,.18),wood:mat(0xb78d60),green:mat(0x83bd3c),white:mat(0xe9ece8),tile:mat(0xaaa49a),blue:mat(0x4b7891),red:mat(0xb95d4b),yellow:mat(0xd5b64f),glass:new THREE.MeshStandardMaterial({color:0x9ac4c8,transparent:true,opacity:.32,roughness:.2})};
const box=new THREE.BoxGeometry(1,1,1), sphere=new THREE.SphereGeometry(.25,14,12);
const obstacles=[]; const targets=[]; const remotes=new Map();
const player={id:null,name:"Pracownik",x:0,z:10,yaw:Math.PI,xp:0,level:1,color:"#2878c8",mesh:null};
let worldState={questStage:0,items:{},activeQuest:null}; let socket=null,toastTimer=null,lastMove=0;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function cube(name,x,y,z,sx,sy,sz,material,collision=false){const o=new THREE.Mesh(box,material);o.name=name;o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=sy>.25;o.receiveShadow=true;scene.add(o);if(collision)obstacles.push({x,z,sx,sz});return o;}
function label(text,x,y,z,scale=3.1){const c=document.createElement('canvas');c.width=512;c.height=100;const ctx=c.getContext('2d');ctx.fillStyle='rgba(247,249,245,.94)';ctx.roundRect(4,4,504,92,16);ctx.fill();ctx.fillStyle='#243139';ctx.font='bold 34px Arial';ctx.textAlign='center';ctx.fillText(text,256,64);const tex=new THREE.CanvasTexture(c);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false}));s.position.set(x,y,z);s.scale.set(scale,.62,1);scene.add(s);return s;}
function roomSign(name,x,z,w=4){cube('Szyld',x,3.35,z,w,.72,.16,M.green);label(name,x,3.37,z+.11,w*.88);}
function partition(x,z,sx,sz,doorGap=false){if(doorGap&&sx>sz){cube('Ściana',x-sx*.28,1.7,z,sx*.44,3,sz,M.wall,true);cube('Ściana',x+sx*.28,1.7,z,sx*.44,3,sz,M.wall,true);}else cube('Ściana',x,1.7,z,sx,3,sz,M.wall,true);}
function rack(x,z,color=M.wood,w=2.2){cube('Regał',x,1.05,z,w,2.1,.72,M.shelf,true);for(let n=0;n<3;n++){cube('Półka',x,.48+n*.62,z-.04,w+.08,.09,.82,M.white);for(let k=0;k<3;k++)cube('Towar',x-w*.32+k*w*.32,.76+n*.62,z-.12,.38,.42,.42,color);}}
function counter(x,z,w=2.8){cube('Lada',x,.62,z,w,1.24,.85,M.dark,true);cube('Blat',x,1.27,z,w+.12,.12,.95,M.green);}
function interaction(id,title,x,z,color=M.green){const o=cube('Punkt '+title,x,.55,z,.72,1.1,.72,mat(color));o.userData.target=id;targets.push({id,title,x,z,mesh:o});label(title.toUpperCase()+' · E',x,1.55,z,2.8);}
function buildWorld(){
  // Hala główna: front sklepu jest przy z=+13, zaplecze z tyłu.
  cube('Posadzka',0,-.3,0,40,.6,30,M.floor);
  cube('Tylna ściana',0,2,-14.8,40,4,.35,M.wall,true); cube('Lewa ściana',-19.8,2,0,.35,4,30,M.wall,true); cube('Prawa ściana',19.8,2,0,.35,4,30,M.wall,true);
  cube('Front lewy',-12,2,14.8,16,4,.35,M.wall,true); cube('Front prawy',12,2,14.8,16,4,.35,M.wall,true);
  // Główna aleja i strefy otwartej sprzedaży.
  label('GŁÓWNA ALEJA',0,3.0,5,4.2);
  // Kuchnie i łazienki — ekspozycje otwarte.
  roomSign('KUCHNIE',-13,-5,4.5); roomSign('ŁAZIENKI',-5,-5,4.5); roomSign('GLAZURA',3,-5,4.5); roomSign('OŚWIETLENIE',12,-5,5);
  for(let i=0;i<3;i++){cube('Zabudowa kuchenna',-13+i*1.35,.95,-7,1.15,1.9,1.0,i%2?M.wood:M.white,true);cube('Blat kuchenny',-13+i*1.35,1.95,-7,1.2,.12,1.05,M.dark);}
  for(let i=0;i<3;i++){cube('Ekspozycja łazienki',-6+i*1.25,.65,-7,.95,1.3,1.0,M.white,true);cube('Lustro',-6+i*1.25,1.8,-7.48,.8,.85,.08,M.glass);}
  for(let i=0;i<4;i++){cube('Ekspozycja płytek',2+i*.9,1.1,-7,.78,2.2,.18,i%2?M.tile:M.white,true);}
  for(let i=0;i<5;i++){const lamp=new THREE.Mesh(new THREE.CylinderGeometry(.08,.38,.28,16),M.yellow);lamp.position.set(10+i,-.0,-7);scene.add(lamp);cube('Lampa zwis',10+i,2.2,-7,.06,1.4,.06,M.dark);}
  // Farby i dywany po bokach wejściowej części hali.
  roomSign('FARBY',-12,4,4); roomSign('DYWANY',12,4,4);
  counter(-12,6,3); for(let i=0;i<4;i++)cube('Wzornik farb',-14+i*1.25,1.3,3,.8,1.8,.22,[M.red,M.yellow,M.blue,M.green][i],true);
  for(let i=0;i<3;i++){const rug=cube('Dywan',11+i*.2,.08,6+i*1.55,3,.08,1.2,[M.red,M.blue,M.wood][i]);rug.rotation.y=.08*i;}
  // Kasy przy wejściu.
  roomSign('KASY I WYJŚCIE',0,12,6); for(let i=0;i<4;i++){counter(-4.5+i*3,10,1.8);cube('Terminal',-4.5+i*3,1.95,9.85,.45,.12,.35,M.dark);}
  // Oddzielone pokoje zaplecza z drzwiami i widocznym wejściem.
  // tylna strefa: reklamacje, montaże, projektowanie, magazyn.
  partition(-13,-11,11,.28,true); partition(-1,-11,11,.28,true); partition(10,-11,9,.28,true);
  partition(-7.5,-8.2,.28,5.6,true); partition(4.5,-8.2,.28,5.6,true);
  roomSign('REKLAMACJE',-13,-13,4.7); roomSign('MONTAŻE',-7,-13,4.2); roomSign('PROJEKTOWANIE',4,-13,5.5); roomSign('MAGAZYN',14,-13,4);
  counter(-14,-10,3); counter(-7,-10,3); counter(3,-10,3); 
  for(let i=0;i<3;i++)rack(12+i*1.6,-10,i%2?M.wood:M.white,1.2);
  // Drzwi / ramy wejść do pokoi.
  cube('Ościeżnica',-13,1.5,-10.9,.18,3,.18,M.dark); cube('Ościeżnica',-9,1.5,-10.9,.18,3,.18,M.dark);
  cube('Ościeżnica',-7,1.5,-10.9,.18,3,.18,M.dark); cube('Ościeżnica',-3,1.5,-10.9,.18,3,.18,M.dark);
  cube('Ościeżnica',2,1.5,-10.9,.18,3,.18,M.dark); cube('Ościeżnica',7,1.5,-10.9,.18,3,.18,M.dark);
  // NPC/markery interakcji.
  interaction('manager','Kierownik',-7,-9.6,0x2878c8);
  interaction('complaints','Reklamacje',-14,-9.4,0xb95d4b);
  interaction('installations','Montaże',-6,-9.4,0x4b7891);
  interaction('design','Projektowanie',3,-9.4,0x8b62b8);
  interaction('kitchen','Kuchnie',-13,-4.1,0x83bd3c);
  interaction('bathroom','Łazienki',-5,-4.1,0x4b7891);
  interaction('tiles','Glazura',3,-4.1,0xb7a58a);
  interaction('lighting','Oświetlenie',12,-4.1,0xd5b64f);
  interaction('paint','Farby',-12,7,0xb95d4b);
  interaction('rugs','Dywany',12,7,0x8b62b8);
  interaction('checkout','Kasy',0,10.8,0x83bd3c);
  interaction('repair','Regał',8,1,0xb95d4b);
  label('WEJŚCIE GŁÓWNE',0,2.5,14,4.2);
}
function makeCharacter(color){const g=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.34,.7,4,9),mat(color));body.position.y=.86;body.castShadow=true;g.add(body);const head=new THREE.Mesh(sphere,mat(0xd0a987));head.position.y=1.55;head.castShadow=true;g.add(head);const vest=new THREE.Mesh(new THREE.BoxGeometry(.74,.38,.16),mat(0x9acb42));vest.position.set(0,.95,.02);g.add(vest);const shadow=new THREE.Mesh(new THREE.CircleGeometry(.48,16),new THREE.MeshBasicMaterial({color:0x182126,transparent:true,opacity:.18}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.02;g.add(shadow);scene.add(g);return g;}
function toast(t){const e=document.getElementById('toast');e.textContent=t;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),3300);}
function connection(ok,t){document.querySelector('.connection').classList.toggle('online',ok);document.getElementById('connectionText').textContent=t;}
function connect(name){const proto=location.protocol==='https:'?'wss:':'ws:';socket=new WebSocket(`${proto}//${location.host}`);socket.addEventListener('open',()=>{connection(true,'Połączono z serwerem');send('hello',{name});document.getElementById('joinModal').style.display='none';toast('Witaj w markecie! Rozejrzyj się po działach.');});socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.type==='welcome'){player.id=m.data.id;applyState(m.data.state);}else if(m.type==='state')applyState(m.data);else if(m.type==='players')applyPlayers(m.data);else if(m.type==='self'){player.x=m.data.x;player.z=m.data.z;player.yaw=m.data.yaw??player.yaw;updatePlayer();}else if(m.type==='notice'||m.type==='error')toast(m.data.message);});socket.addEventListener('close',()=>connection(false,'Rozłączono'));socket.addEventListener('error',()=>connection(false,'Błąd połączenia'));}
function applyState(s){worldState=s.world||worldState;applyPlayers(s.players||[]);hud();}
function applyPlayers(list){const active=new Set();for(const p of list){active.add(p.id);if(p.id===player.id){player.name=p.name;player.x=p.x;player.z=p.z;player.xp=p.xp;player.level=p.level;player.color=p.color;updatePlayer();continue;}let r=remotes.get(p.id);if(!r){r={mesh:makeCharacter(p.color),data:p};remotes.set(p.id,r);}r.data=p;r.mesh.position.set(p.x,0,p.z);if(p.yaw!==undefined)r.mesh.rotation.y=p.yaw;}for(const [id,r] of remotes)if(!active.has(id)){scene.remove(r.mesh);remotes.delete(id);}document.getElementById('playerCount').textContent=`${list.length}/4`;document.getElementById('teamList').innerHTML=list.map(p=>`<div class="team-member"><i class="team-dot" style="background:${p.color}"></i>${escapeHtml(p.name)} <span style="color:#8f9da4">· poz. ${p.level}</span></div>`).join('');hud();}
function hud(){const q=worldState.activeQuest;document.getElementById('questTitle').textContent=q?q.title:'Wolna zmiana';document.getElementById('questObjective').textContent=q?q.objective:'Zwiedzaj działy i pomagaj klientom.';document.getElementById('questProgress').textContent=`ETAP ${Math.min((worldState.questStage||0)+1,3)} / 3`;document.getElementById('playerName').textContent=player.name;document.getElementById('avatar').textContent=(player.name[0]||'P').toUpperCase();document.getElementById('levelText').textContent=`Poziom ${player.level}`;document.getElementById('xpText').textContent=`${player.xp} EXP`;document.getElementById('xpFill').style.width=`${(player.xp%300)/300*100}%`;const it=Object.entries(worldState.items||{});document.getElementById('inventoryItems').textContent=it.length?it.map(([n,c])=>`${n} × ${c}`).join(' · '):'Pusty';}
function escapeHtml(t){return String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function send(type,data={}){if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type,data}));}
function updatePlayer(){if(!player.mesh)player.mesh=makeCharacter(player.color);player.mesh.position.set(player.x,0,player.z);player.mesh.rotation.y=player.yaw;}
function closestTarget(){return targets.map(t=>({...t,d:Math.hypot(player.x-t.x,player.z-t.z)})).sort((a,b)=>a.d-b.d)[0];}
function interact(){const t=closestTarget();if(t&&t.d<2.6)send('interact',{target:t.id});else toast('Podejdź bliżej stanowiska oznaczonego „E”.');}
const keys=new Set();window.addEventListener('keydown',e=>{if(['KeyW','KeyA','KeyS','KeyD','KeyE','KeyI'].includes(e.code))e.preventDefault();keys.add(e.code);if(e.code==='KeyE'&&!e.repeat)interact();if(e.code==='KeyI'&&!e.repeat){const a=Object.entries(worldState.items||{}).map(([n,c])=>`${n} × ${c}`).join(', ');toast(a||'Twój ekwipunek jest pusty.');}});window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());
function movement(){let f=0,s=0;if(keys.has('KeyW'))f+=1;if(keys.has('KeyS'))f-=1;if(keys.has('KeyA'))s-=1;if(keys.has('KeyD'))s+=1;if(!f&&!s)return;const len=Math.hypot(f,s);f/=len;s/=len;const speed=.19;const dx=Math.sin(player.yaw)*f+Math.cos(player.yaw)*s;const dz=Math.cos(player.yaw)*f-Math.sin(player.yaw)*s;const now=performance.now();if(now-lastMove>45){send('move',{x:dx,z:dz,yaw:Math.atan2(dx,dz)});lastMove=now;}}
function animate(){requestAnimationFrame(animate);movement();const look=new THREE.Vector3(player.x,1.1,player.z);const behind=new THREE.Vector3(0,6.8,-10.5).applyAxisAngle(new THREE.Vector3(0,1,0),player.yaw);const desired=look.clone().add(behind);camera.position.lerp(desired,.09);camera.lookAt(look);renderer.render(scene,camera);}
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));});
buildWorld();updatePlayer();document.getElementById('joinButton').addEventListener('click',()=>{const n=document.getElementById('nameInput').value.trim().slice(0,18)||'Pracownik';connect(n);});animate();
