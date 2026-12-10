import * as THREE from "three";

const gameRoot = document.getElementById("game");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9aa9ad);
scene.fog = new THREE.Fog(0x9aa9ad, 26, 65);

const camera = new THREE.OrthographicCamera(-12, 12, 6.75, -6.75, 0.1, 100);
camera.position.set(0, 17, 15);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
gameRoot.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x59604e, 2.0));
const sun = new THREE.DirectionalLight(0xfff0d7, 2.2);
sun.position.set(-8, 18, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
scene.add(sun);

const mat = (color, roughness = 0.85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const materials = {
  floor: mat(0x777e7a), wall: mat(0xb9c0bd), shelf: mat(0x59636a, .65, .25),
  shelfBoard: mat(0x9da5a2), box1: mat(0xb98a50), box2: mat(0x6d927b),
  box3: mat(0xc0c3bd), green: mat(0x7dbb35), counter: mat(0x334a53),
  tile: mat(0x9b8b73), red: mat(0xa34b38)
};
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const sphereGeo = new THREE.SphereGeometry(.28, 12, 10);
const worldObjects = [];
const remotePlayers = new Map();
const local = { id: null, name: "Pracownik", x: -3, z: 3, xp: 0, level: 1, color: "#2878c8", mesh: null };
let worldState = { questStage: 0, questCompleted: [], items: {}, repaired: false, activeQuest: null };
let socket = null;
let toastTimer = null;
let lastMoveSent = 0;

function addBox(name, x, y, z, sx, sy, sz, material, collision = false) {
  const mesh = new THREE.Mesh(boxGeo, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = sy > .3;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (collision) worldObjects.push({ x, z, sx, sz });
  return mesh;
}
function addLabel(text, x, y, z, color = "#182126") {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 96;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(246,248,245,.94)";
  ctx.roundRect(4, 4, 504, 88, 14); ctx.fill();
  ctx.fillStyle = color; ctx.font = "bold 34px Arial"; ctx.textAlign = "center";
  ctx.fillText(text, 256, 61);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.position.set(x, y, z); sprite.scale.set(3.2, .6, 1); scene.add(sprite);
  return sprite;
}
function createShelf(x, z, number) {
  addBox("ShelfFrame", x, 1.05, z, 2.35, 2.1, .7, materials.shelf, true);
  for (let level = 0; level < 3; level++) {
    addBox("ShelfBoard", x, .48 + level * .65, z - .05, 2.48, .10, .95, materials.shelfBoard);
    for (let i = 0; i < 3; i++) {
      const m = [materials.box1, materials.box2, materials.box3][i];
      addBox("Product", x - .72 + i * .72, .78 + level * .65, z - .08, .46, .48, .48, m);
    }
  }
  addLabel(`REGAŁ ${String(number).padStart(2, "0")}`, x, 2.55, z, "#1c2a30");
}
function buildWorld() {
  addBox("Floor", 0, -.3, 0, 26, .6, 20, materials.floor);
  addBox("BackWall", 0, 2, -9.9, 26, 4, .35, materials.wall);
  addBox("LeftWall", -12.9, 2, 0, .35, 4, 20, materials.wall);
  addBox("RightWall", 12.9, 2, 0, .35, 4, 20, materials.wall);
  let n = 1;
  for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) createShelf(-7.5 + col * 4.8, -5.2 + row * 4.1, n++);
  addBox("ServiceCounter", 8.7, .65, 5.9, 4, 1.3, 1.2, materials.counter, true);
  addLabel("PUNKT OBSŁUGI", 8.7, 2.0, 5.9);
  addBox("WarehouseDoor", -10.2, 1.5, 7, .35, 3, 3, materials.shelf, true);
  addLabel("MAGAZYN", -9, 2.8, 7);
  addLabel("DZIAŁ BUDOWLANY", 0, 3.2, -9.2);
  addLabel("NARZĘDZIA", -7.5, 2.8, -5.2);
  addBox("ManagerMarker", 8, .45, 3.7, .8, .9, .8, mat(0x2878c8));
  addLabel("KIEROWNIK · E", 8, 1.35, 3.7);
  addBox("TilesMarker", -9.4, .45, -6.5, .85, .85, .85, materials.tile);
  addLabel("PŁYTKI · E", -9.4, 1.35, -6.5);
  addBox("RepairMarker", 5, .45, -6.5, .85, .85, .85, materials.red);
  addLabel("REGAŁ · E", 5, 1.35, -6.5);
}
function makeCharacter(color) {
  const group = new THREE.Group();
  const bodyMat = mat(color);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.34, .65, 4, 8), bodyMat);
  body.position.y = .82; body.castShadow = true; group.add(body);
  const head = new THREE.Mesh(sphereGeo, mat(0xd0a987));
  head.position.y = 1.48; head.castShadow = true; group.add(head);
  const vest = new THREE.Mesh(new THREE.BoxGeometry(.72, .35, .12), mat(0x9acb42));
  vest.position.set(0, .9, -.03); group.add(vest);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.48, 16), new THREE.MeshBasicMaterial({ color: 0x182126, transparent: true, opacity: .18 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .02; group.add(shadow);
  scene.add(group);
  return group;
}
function updateLocalVisual() {
  if (!local.mesh) local.mesh = makeCharacter(local.color);
  local.mesh.position.set(local.x, 0, local.z);
}
function showToast(message) {
  const el = document.getElementById("toast");
  el.textContent = message; el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}
function setConnection(online, text) {
  const box = document.querySelector(".connection");
  box.classList.toggle("online", online);
  document.getElementById("connectionText").textContent = text;
}
function connect(name) {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${protocol}//${location.host}`);
  socket.addEventListener("open", () => {
    setConnection(true, "Połączono z serwerem");
    socket.send(JSON.stringify({ type: "hello", data: { name } }));
    document.getElementById("joinModal").style.display = "none";
    showToast("Witaj w markecie! Odszukaj kierownika.");
  });
  socket.addEventListener("message", event => {
    const msg = JSON.parse(event.data);
    if (msg.type === "welcome") {
      local.id = msg.data.id;
      applyState(msg.data.state);
    } else if (msg.type === "state") applyState(msg.data);
    else if (msg.type === "players") applyPlayers(msg.data);
    else if (msg.type === "self") {
      local.x = msg.data.x; local.z = msg.data.z; updateLocalVisual();
    } else if (msg.type === "notice") showToast(msg.data.message);
    else if (msg.type === "error") showToast(msg.data.message);
  });
  socket.addEventListener("close", () => setConnection(false, "Rozłączono"));
  socket.addEventListener("error", () => setConnection(false, "Błąd połączenia"));
}
function applyState(state) {
  worldState = state.world || worldState;
  applyPlayers(state.players || []);
  updateHUD();
}
function applyPlayers(players) {
  const active = new Set();
  for (const p of players) {
    active.add(p.id);
    if (p.id === local.id) {
      local.name = p.name; local.x = p.x; local.z = p.z; local.xp = p.xp; local.level = p.level; local.color = p.color;
      updateLocalVisual();
      continue;
    }
    let entry = remotePlayers.get(p.id);
    if (!entry) {
      entry = { mesh: makeCharacter(p.color), data: p };
      remotePlayers.set(p.id, entry);
    }
    entry.data = p;
    entry.mesh.position.set(p.x, 0, p.z);
  }
  for (const [id, entry] of remotePlayers) {
    if (!active.has(id)) { scene.remove(entry.mesh); remotePlayers.delete(id); }
  }
  document.getElementById("playerCount").textContent = `${players.length}/4`;
  document.getElementById("teamList").innerHTML = players.map(p =>
    `<div class="team-member"><i class="team-dot" style="background:${p.color}"></i>${escapeHtml(p.name)} <span style="color:#8f9da4">· poz. ${p.level}</span></div>`
  ).join("");
  updateHUD();
}
function updateHUD() {
  const q = worldState.activeQuest;
  document.getElementById("questTitle").textContent = q ? q.title : "Kampania ukończona!";
  document.getElementById("questObjective").textContent = q ? q.objective : "Wykonaliście wszystkie zadania prototypu.";
  document.getElementById("questProgress").textContent = `ETAP ${Math.min((worldState.questStage || 0) + 1, 3)} / 3`;
  document.getElementById("playerName").textContent = local.name;
  document.getElementById("avatar").textContent = (local.name[0] || "P").toUpperCase();
  document.getElementById("levelText").textContent = `Poziom ${local.level}`;
  document.getElementById("xpText").textContent = `${local.xp} EXP`;
  document.getElementById("xpFill").style.width = `${(local.xp % 300) / 300 * 100}%`;
  const items = Object.entries(worldState.items || {});
  document.getElementById("inventoryItems").textContent = items.length ? items.map(([name, count]) => `${name} × ${count}`).join(" · ") : "Pusty";
}
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function send(type, data = {}) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type, data }));
}
function nearestInteractable() {
  const targets = [
    { id: "manager", x: 8, z: 3.7 },
    { id: "tiles", x: -9.4, z: -6.5 },
    { id: "repair", x: 5, z: -6.5 }
  ];
  return targets.map(t => ({ ...t, d: Math.hypot(local.x - t.x, local.z - t.z) })).sort((a,b) => a.d-b.d)[0];
}
function interact() {
  const target = nearestInteractable();
  if (target && target.d < 2.8) send("interact", { target: target.id });
  else showToast("Podejdź bliżej oznaczonego obiektu.");
}
const keys = new Set();
window.addEventListener("keydown", e => {
  if (["KeyW","KeyA","KeyS","KeyD","KeyE","KeyI"].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === "KeyE" && !e.repeat) interact();
  if (e.code === "KeyI" && !e.repeat) {
    const inv = Object.entries(worldState.items || {}).map(([n,c]) => `${n} × ${c}`).join(", ");
    showToast(inv || "Twój ekwipunek jest pusty.");
  }
});
window.addEventListener("keyup", e => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());

function updateMovement() {
  let x = 0, z = 0;
  if (keys.has("KeyA")) x -= 1;
  if (keys.has("KeyD")) x += 1;
  if (keys.has("KeyW")) z -= 1;
  if (keys.has("KeyS")) z += 1;
  if (x || z) {
    const len = Math.hypot(x, z); x /= len; z /= len;
    const now = performance.now();
    if (now - lastMoveSent > 45) {
      send("move", { x, z });
      lastMoveSent = now;
    }
  }
}
function animate() {
  requestAnimationFrame(animate);
  updateMovement();
  const targetX = local.x, targetZ = local.z;
  camera.position.x += (targetX - camera.position.x) * .06;
  camera.position.z += (targetZ + 15 - camera.position.z) * .06;
  camera.lookAt(targetX, 0, targetZ);
  renderer.render(scene, camera);
}
window.addEventListener("resize", () => {
  const aspect = window.innerWidth / window.innerHeight;
  const h = 13.5;
  camera.left = -h * aspect / 2; camera.right = h * aspect / 2;
  camera.top = h / 2; camera.bottom = -h / 2;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
});

buildWorld();
const aspect = window.innerWidth / window.innerHeight;
camera.left = -13.5 * aspect / 2; camera.right = 13.5 * aspect / 2;
camera.top = 6.75; camera.bottom = -6.75; camera.updateProjectionMatrix();
document.getElementById("joinButton").addEventListener("click", () => {
  const name = document.getElementById("nameInput").value.trim().slice(0,18) || "Pracownik";
  connect(name);
});
animate();
