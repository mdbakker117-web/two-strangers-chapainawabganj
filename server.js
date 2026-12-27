const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.ALLOWED_ORIGIN || "*" } });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_, res) => res.json({ ok: true }));

// In-memory MVP queue. For production, use Redis + persistent moderation storage.
const waiting = [];
const waitingModes = new Map();
const partners = new Map();
const blockedPairs = new Set();
const reports = [];
const pairKey = (a,b) => [a,b].sort().join(":");

function removeFromQueue(id) {
  const i = waiting.indexOf(id);
  if (i !== -1) waiting.splice(i, 1);
  waitingModes.delete(id);
}
function disconnectPair(id, reason="partner-left") {
  const peer = partners.get(id);
  partners.delete(id);
  if (peer) {
    partners.delete(peer);
    io.to(peer).emit("partner-left", { reason });
  }
}
function findPartner(id, mode="text") {
  for (let i=0; i<waiting.length; i++) {
    const candidate = waiting[i];
    if (candidate === id) continue;
    if (waitingModes.get(candidate) !== mode) continue;
    if (blockedPairs.has(pairKey(id,candidate))) continue;
    waiting.splice(i,1);
    partners.set(id,candidate);
    partners.set(candidate,id);
    io.to(id).emit("matched", { mode:"random", initiator:id < candidate });
    io.to(candidate).emit("matched", { mode:"random", initiator:candidate < id });
    return true;
  }
  if (!waiting.includes(id)) waiting.push(id);
  waitingModes.set(id, mode);
  io.to(id).emit("searching");
  return false;
}

io.on("connection", socket => {
  socket.on("find-partner", payload => {
    disconnectPair(socket.id);
    removeFromQueue(socket.id);
    findPartner(socket.id, payload?.mode === "video" ? "video" : "text");
  });

  socket.on("text-message", payload => {
    const peer = partners.get(socket.id);
    const text = typeof payload?.text === "string" ? payload.text.trim().slice(0,1000) : "";
    if (!peer || !text) return;
    io.to(peer).emit("text-message", { text, from:"stranger", at:Date.now() });
  });

  // WebRTC signaling relay. Media streams remain peer-to-peer.
  for (const event of ["webrtc-offer","webrtc-answer","webrtc-ice"]) {
    socket.on(event, payload => {
      const peer = partners.get(socket.id);
      if (peer) io.to(peer).emit(event, payload);
    });
  }

  socket.on("next-partner", payload => {
    disconnectPair(socket.id, "next");
    removeFromQueue(socket.id);
    findPartner(socket.id, payload?.mode === "video" ? "video" : "text");
  });

  socket.on("leave-chat", () => {
    removeFromQueue(socket.id);
    disconnectPair(socket.id);
  });

  socket.on("block-partner", () => {
    const peer = partners.get(socket.id);
    if (peer) blockedPairs.add(pairKey(socket.id,peer));
    removeFromQueue(socket.id);
    disconnectPair(socket.id, "blocked");
    socket.emit("blocked");
  });

  socket.on("report-partner", payload => {
    const peer = partners.get(socket.id);
    reports.push({ reporter:socket.id, reported:peer || null, reason:String(payload?.reason || "unspecified").slice(0,200), at:Date.now() });
    removeFromQueue(socket.id);
    disconnectPair(socket.id, "reported");
    socket.emit("reported");
    // Production: persist reports, rate-limit, review and suspend abusive accounts.
  });

  socket.on("disconnect", () => {
    removeFromQueue(socket.id);
    disconnectPair(socket.id);
  });
});

server.listen(PORT, () => console.log(`Two Strangers running on port ${PORT}`));
