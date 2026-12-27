const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 3e6
});

app.use(express.static(__dirname));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/health", (req, res) => {
  res.json({ status: "OK" });
});

let waitingUser = null;
const rooms = new Map();
const partners = new Map();

function sendStatus(room) {
  const unlocked = room.messageCount >= 20;

  room.users.forEach(id => {
    io.to(id).emit("chat-status", {
      count: room.messageCount,
      imageUnlocked: unlocked
    });
  });
}

function disconnectFromRoom(id) {
  const roomId = partners.get(id);
  if (!roomId) return;

  const room = rooms.get(roomId);
  partners.delete(id);

  if (!room) return;

  room.users = room.users.filter(user => user !== id);

  room.users.forEach(other => {
    partners.delete(other);
    io.to(other).emit("partner-left");
  });

  rooms.delete(roomId);
}

io.on("connection", socket => {

  socket.on("find-partner", () => {
    disconnectFromRoom(socket.id);

    if (waitingUser && waitingUser !== socket.id) {
      const other = waitingUser;
      waitingUser = null;

      const roomId = crypto.randomUUID();

      const room = {
        users: [socket.id, other],
        messageCount: 0
      };

      rooms.set(roomId, room);
      partners.set(socket.id, roomId);
      partners.set(other, roomId);

      socket.join(roomId);
      io.sockets.sockets.get(other)?.join(roomId);

      io.to(roomId).emit("partner-found");
      sendStatus(room);

    } else {
      waitingUser = socket.id;
      socket.emit("waiting");
    }
  });

  socket.on("text-message", message => {
    const roomId = partners.get(socket.id);
    const room = rooms.get(roomId);

    if (!room || !room.users.includes(socket.id)) return;
    if (typeof message !== "string") return;

    message = message.trim().slice(0, 2000);
    if (!message) return;

    room.messageCount++;

    room.users.forEach(id => {
      io.to(id).emit("new-message", {
        sender: id === socket.id ? "You" : "Stranger",
        message,
        count: room.messageCount
      });
    });

    sendStatus(room);
  });

  socket.on("send-image", data => {
    const roomId = partners.get(socket.id);
    const room = rooms.get(roomId);

    if (!room || room.messageCount < 20) {
      socket.emit("image-error", "২০টি মেসেজের আগে ছবি পাঠানো যাবে না।");
      return;
    }

    if (typeof data !== "string") return;
    if (!data.startsWith("data:image/")) return;
    if (data.length > 2e6) {
      socket.emit("image-error", "ছবিটি ১.৫ MB-এর মধ্যে রাখুন।");
      return;
    }

    room.users.forEach(id => {
      io.to(id).emit("new-image", {
        sender: id === socket.id ? "You" : "Stranger",
        image: data
      });
    });
  });

  socket.on("friend-request", () => {
    const roomId = partners.get(socket.id);
    const room = rooms.get(roomId);
    if (!room) return;

    const other = room.users.find(id => id !== socket.id);
    if (other) {
      io.to(other).emit("friend-request-received");
      socket.emit("friend-request-sent");
    }
  });

  socket.on("friend-accept", () => {
    const roomId = partners.get(socket.id);
    const room = rooms.get(roomId);
    if (!room) return;

    const other = room.users.find(id => id !== socket.id);
    if (other) {
      io.to(other).emit("friend-request-accepted");
      socket.emit("friend-request-accepted");
    }
  });

  socket.on("next-partner", () => {
    disconnectFromRoom(socket.id);
    socket.emit("partner-left");
  });

  socket.on("disconnect", () => {
    if (waitingUser === socket.id) waitingUser = null;
    disconnectFromRoom(socket.id);
  });

});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});
