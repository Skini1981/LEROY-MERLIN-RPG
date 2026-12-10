const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS = 4;
const TICK_MS = 50;

const app = express();
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_req, res) => res.json({ ok: true, game: "Leroy Merlin RPG", version: "0.1.0" }));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const players = new Map();
const world = {
  questStage: 0,
  questCompleted: [],
  items: {},
  repaired: false
};

const QUESTS = [
  { id: "welcome", title: "Witaj w pracy", objective: "Porozmawiaj z kierownikiem", reward: 100 },
  { id: "tiles", title: "Brakujący produkt", objective: "Odbierz paczkę płytek w magazynie", reward: 180 },
  { id: "repair", title: "Awaria regału", objective: "Napraw uszkodzony regał", reward: 250 }
];

function activeQuest() {
  return QUESTS[Math.min(world.questStage, QUESTS.length - 1)] || null;
}
function publicState() {
  return {
    players: [...players.values()].map(p => ({
      id: p.id, name: p.name, x: p.x, z: p.z, color: p.color,
      level: p.level, xp: p.xp
    })),
    world: {
      questStage: world.questStage,
      questCompleted: world.questCompleted,
      items: world.items,
      repaired: world.repaired,
      activeQuest: activeQuest()
    }
  };
}
function send(ws, type, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type, data }));
}
function broadcast(type, data) {
  const message = JSON.stringify({ type, data });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(message);
  }
}
function broadcastState() {
  broadcast("state", publicState());
}
function cleanName(value) {
  const name = String(value || "Pracownik").replace(/[<>]/g, "").trim().slice(0, 18);
  return name || "Pracownik";
}
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

wss.on("connection", (ws) => {
  if (players.size >= MAX_PLAYERS) {
    send(ws, "error", { message: "Serwer jest pełny (maksymalnie 4 graczy)." });
    ws.close();
    return;
  }

  const id = crypto.randomUUID();
  const palette = ["#2878c8", "#d56b32", "#39966a", "#8b62b8"];
  const color = palette[players.size % palette.length];
  const player = { id, name: "Pracownik", x: -3 + players.size * 1.4, z: 3, color, xp: 0, level: 1 };
  players.set(id, player);
  ws.playerId = id;
  send(ws, "welcome", { id, state: publicState() });
  broadcast("notice", { message: `${player.name} dołączył do sesji.` });
  broadcastState();

  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    const p = players.get(ws.playerId);
    if (!p || !msg || typeof msg.type !== "string") return;

    if (msg.type === "hello") {
      p.name = cleanName(msg.data?.name);
      broadcast("notice", { message: `${p.name} dołączył do sesji.` });
      broadcastState();
    }

    if (msg.type === "move") {
      const dx = Math.max(-1, Math.min(1, Number(msg.data?.x) || 0));
      const dz = Math.max(-1, Math.min(1, Number(msg.data?.z) || 0));
      const len = Math.hypot(dx, dz) || 1;
      const speed = 0.22;
      p.x = Math.max(-11.5, Math.min(11.5, p.x + (dx / len) * speed));
      p.z = Math.max(-8.5, Math.min(8.5, p.z + (dz / len) * speed));
      send(ws, "self", { x: p.x, z: p.z });
    }

    if (msg.type === "interact") {
      const target = String(msg.data?.target || "");
      const targets = {
        manager: { x: 8, z: 3.7, stage: 0, text: "Kierownik: Witaj na pokładzie! Teraz znajdź paczkę płytek." },
        tiles: { x: -9.4, z: -6.5, stage: 1, text: "Odebrano paczkę płytek. Zadanie wykonane!" },
        repair: { x: 5, z: -6.5, stage: 2, text: "Regał naprawiony! Dobra robota zespołowa." }
      };
      const t = targets[target];
      if (!t || t.stage !== world.questStage || distance(p, t) > 2.8) {
        send(ws, "notice", { message: "Podejdź bliżej właściwego obiektu lub sprawdź aktywny quest." });
        return;
      }
      world.questCompleted.push(target);
      world.questStage = Math.min(world.questStage + 1, QUESTS.length);
      const completed = QUESTS[t.stage];
      p.xp += completed.reward;
      p.level = Math.min(30, 1 + Math.floor(p.xp / 300));
      if (target === "tiles") world.items["Paczka płytek"] = (world.items["Paczka płytek"] || 0) + 1;
      if (target === "repair") world.repaired = true;
      broadcast("notice", { message: `${p.name}: ${t.text} (+${completed.reward} EXP)` });
      broadcastState();
    }
  });

  ws.on("close", () => {
    const leaving = players.get(ws.playerId);
    players.delete(ws.playerId);
    if (leaving) broadcast("notice", { message: `${leaving.name} opuścił sesję.` });
    broadcastState();
  });
});

setInterval(() => {
  broadcast("players", [...players.values()].map(p => ({
    id: p.id, name: p.name, x: p.x, z: p.z, color: p.color, level: p.level, xp: p.xp
  })));
}, TICK_MS);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Leroy Merlin RPG 0.1 działa na http://localhost:${PORT}`);
});
