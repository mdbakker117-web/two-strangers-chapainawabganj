
const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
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

const profiles = new Map();
const onlineUsers = new Map();
const friendRequests = new Map();
const friendships = new Map();
const rooms = new Map();
const partners = new Map();

let waitingUser = null;

function getFriends(id) {
  return [...(friendships.get(id) || [])];
}

function sendStatus(room) {
  room.users.forEach(id => {
    io.to(id).emit("chat-status", {
      count: room.messageCount,
      imageUnlocked: room.messageCount >= 20
    });
  });
}

function sendFriends(id) {
  const friends = getFriends(id)
    .map(fid => profiles.get(fid))
    .filter(Boolean);

  io.to(onlineUsers.get(id) || "").emit("my-friends", friends);
}

function sendRequests(id) {
  const requests = [...(friendRequests.get(id) || [])]
    .map(fid => profiles.get(fid))
    .filter(Boolean);

  io.to(onlineUsers.get(id) || "").emit("my-requests", requests);
}

function disconnectFromRoom(id) {
  const roomId = partners.get(id);
  if (!roomId) return;

  const room = rooms.get(roomId);
  partners.delete(id);

  if (!room) return;

  room.users.forEach(userId => {
    partners.delete(userId);
    if (userId !== id) {
      io.to(userId).emit("partner-left");
    }
  });

  rooms.delete(roomId);
}

io.on("connection", socket => {

  // PROFILE
  socket.on("save-profile", profile => {
    if (!profile || typeof profile.userId !== "string") return;

    const id = profile.userId.slice(0, 80);
    const name = String(profile.name || "").trim().slice(0, 30);
    const username = String(profile.username || "").trim().slice(0, 30);
    const gender = ["Male", "Female"].includes(profile.gender)
      ? profile.gender : "";

    if (!name || !username || !gender) return;

    const user = {
      userId: id,
      name,
      username,
      gender,
      bio: String(profile.bio || "").slice(0, 150)
    };

    profiles.set(id, user);
    onlineUsers.set(id, socket.id);
    socket.data.userId = id;

    socket.emit("profile-saved", user);
    sendFriends(id);
    sendRequests(id);
  });

  // RANDOM MATCH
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
      const otherSocket = io.sockets.sockets.get(other);
      if (otherSocket) otherSocket.join(roomId);

      io.to(roomId).emit("partner-found");
      sendStatus(room);
    } else {
      waitingUser = socket.id;
      socket.emit("waiting");
    }
  });

  // TEXT CHAT
  socket.on("text-message", message => {
    const room = rooms.get(partners.get(socket.id));

    if (!room || !room.users.includes(socket.id)) return;
    if (typeof message !== "string") return;

    message = message.trim().slice(0, 2000);
    if (!message) return;

    room.messageCount++;

    room.users.forEach(id => {
      io.to(id).emit("new-message", {
        sender: id === socket.id ? "You" : "Stranger",
        message
      });
    });

    sendStatus(room);
  });

  // IMAGE SHARING
  socket.on("send-image", data => {
    const room = rooms.get(partners.get(socket.id));

    if (!room || room.messageCount < 20) {
      socket.emit("image-error", "২০টি মেসেজের আগে ছবি পাঠানো যাবে না।");
      return;
    }

    if (typeof data !== "string" ||
        !/^data:image\/(jpeg|png|webp);base64,/.test(data) ||
        data.length > 2e6) {
      socket.emit("image-error", "ছবিটি সঠিক নয় অথবা অনেক বড়।");
      return;
    }

    room.users.forEach(id => {
      io.to(id).emit("new-image", {
        sender: id === socket.id ? "You" : "Stranger",
        image: data
      });
    });
  });

  // FRIEND REQUEST
  socket.on("send-friend-request", targetId => {
    const id = socket.data.userId;

    if (!id || typeof targetId !== "string" ||
        id === targetId || !profiles.has(targetId)) return;

    if (friendships.get(id)?.has(targetId)) return;

    const requests = friendRequests.get(targetId) || new Set();
    requests.add(id);
    friendRequests.set(targetId, requests);

    const targetSocket = onlineUsers.get(targetId);
    if (targetSocket) {
      io.to(targetSocket).emit("new-friend-request", profiles.get(id));
    }

    socket.emit("friend-request-sent");
  });

  socket.on("accept-friend-request", senderId => {
    const id = socket.data.userId;
    if (!id || !friendRequests.get(id)?.has(senderId)) return;

    friendRequests.get(id).delete(senderId);

    const mine = friendships.get(id) || new Set();
    const theirs = friendships.get(senderId) || new Set();

    mine.add(senderId);
    theirs.add(id);

    friendships.set(id, mine);
    friendships.set(senderId, theirs);

    sendFriends(id);

    const otherSocket = onlineUsers.get(senderId);
    if (otherSocket) {
      io.to(otherSocket).emit("friend-request-accepted",
        profiles.get(id));
      sendFriends(senderId);
    }

    sendRequests(id);
  });

  socket.on("reject-friend-request", senderId => {
    const id = socket.data.userId;
    if (!id) return;

    friendRequests.get(id)?.delete(senderId);
    sendRequests(id);
  });

  socket.on("remove-friend", friendId => {
    const id = socket.data.userId;
    if (!id) return;

    friendships.get(id)?.delete(friendId);
    friendships.get(friendId)?.delete(id);

    sendFriends(id);

    const otherSocket = onlineUsers.get(friendId);
    if (otherSocket) sendFriends(friendId);
  });

  // FRIEND CHAT
  socket.on("friend-message", ({ to, message } = {}) => {
    const id = socket.data.userId;
    if (!id || !friendships.get(id)?.has(to)) return;
    if (typeof message !== "string") return;

    const clean = message.trim().slice(0, 2000);
    if (!clean) return;

    const targetSocket = onlineUsers.get(to);

    if (targetSocket) {
      io.to(targetSocket).emit("friend-message-received", {
        from: id,
        name: profiles.get(id)?.name || "Friend",
        message: clean
      });
    }

    socket.emit("friend-message-sent", { to, message: clean });
  });

  // BLOCK / REPORT
  socket.on("block-partner", () => {
    disconnectFromRoom(socket.id);
    socket.emit("partner-left");
  });

  socket.on("report-partner", () => {
    socket.emit("report-received", "Report submitted.");
  });

  socket.on("next-partner", () => {
    disconnectFromRoom(socket.id);
    socket.emit("partner-left");
  });

  socket.on("disconnect", () => {
    if (waitingUser === socket.id) waitingUser = null;

    disconnectFromRoom(socket.id);

    const id = socket.data.userId;

    if (id && onlineUsers.get(id) === socket.id) {
      onlineUsers.delete(id);

      getFriends(id).forEach(fid => {
        const target = onlineUsers.get(fid);
        if (target) {
          io.to(target).emit("friend-offline", id);
        }
      });
    }
  });

});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});
