
const socket = io();

const status = document.getElementById("status");
const messages = document.getElementById("messages");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const findButton = document.getElementById("findButton");
const imageInput = document.getElementById("imageInput");
const imageButton = document.getElementById("imageButton");
const friendButton = document.getElementById("friendButton");
const acceptButton = document.getElementById("acceptButton");
const counter = document.getElementById("counter");

let imageUnlocked = false;
let connected = false;

function addMessage(sender, message) {
  const item = document.createElement("div");
  item.className = "message";
  const heading = document.createElement("b");
  heading.textContent = sender + ": ";
  const content = document.createElement("span");
  content.textContent = message;
  item.append(heading, content);
  messages.appendChild(item);
  messages.scrollTop = messages.scrollHeight;
}

function updateImageAccess(count, unlocked) {
  imageUnlocked = unlocked;
  counter.textContent = `মেসেজ: ${count}/20`;

  imageButton.disabled = !unlocked;

  if (unlocked) {
    status.textContent = "ছবি পাঠানোর সুবিধা চালু হয়েছে!";
  } else {
    status.textContent = `ছবি পাঠাতে আরও ${20 - count}টি মেসেজ প্রয়োজন।`;
  }
}

findButton.onclick = () => {
  messages.innerHTML = "";
  connected = false;
  status.textContent = "অপরিচিত কাউকে খোঁজা হচ্ছে...";
  socket.emit("find-partner");
};

sendButton.onclick = sendMessage;

messageInput.addEventListener("keydown", event => {
  if (event.key === "Enter") sendMessage();
});

function sendMessage() {
  const message = messageInput.value.trim();

  if (!connected || !message) return;

  socket.emit("text-message", message);
  messageInput.value = "";
}

imageButton.onclick = () => {
  if (!imageUnlocked) {
    alert("২০টি মেসেজের আগে ছবি পাঠানো যাবে না।");
    return;
  }
  imageInput.click();
};

imageInput.onchange = () => {
  const file = imageInput.files[0];
  if (!file) return;

  if (file.size > 1.5 * 1024 * 1024) {
    alert("ছবির সাইজ ১.৫ MB-এর কম হতে হবে।");
    imageInput.value = "";
    return;
  }

  if (!file.type.startsWith("image/")) {
    alert("শুধু ছবি পাঠানো যাবে।");
    imageInput.value = "";
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    socket.emit("send-image", reader.result);
  };

  reader.readAsDataURL(file);
  imageInput.value = "";
};

friendButton.onclick = () => {
  socket.emit("friend-request");
};

acceptButton.onclick = () => {
  socket.emit("friend-accept");
};

socket.on("waiting", () => {
  status.textContent = "অন্য কাউকে খোঁজা হচ্ছে...";
});

socket.on("partner-found", () => {
  connected = true;
  status.textContent = "একজন Stranger যুক্ত হয়েছে। কথা শুরু করো!";
});

socket.on("chat-status", data => {
  updateImageAccess(data.count, data.imageUnlocked);
});

socket.on("new-message", data => {
  addMessage(data.sender, data.message);
});

socket.on("new-image", data => {
  const item = document.createElement("div");
  item.className = "message";

  const title = document.createElement("b");
  title.textContent = data.sender + ": ";

  const img = document.createElement("img");
  img.src = data.image;
  img.alt = "Shared image";
  img.style.maxWidth = "220px";
  img.style.display = "block";

  item.append(title, img);
  messages.appendChild(item);
});

socket.on("image-error", message => {
  alert(message);
});

socket.on("friend-request-received", () => {
  status.textContent = "তোমার কাছে Friend Request এসেছে!";
  acceptButton.hidden = false;
});

socket.on("friend-request-sent", () => {
  status.textContent = "Friend Request পাঠানো হয়েছে।";
});

socket.on("friend-request-accepted", () => {
  status.textContent = "Friend Request গ্রহণ করা হয়েছে!";
  acceptButton.hidden = true;
});

socket.on("partner-left", () => {
  connected = false;
  imageUnlocked = false;
  imageButton.disabled = true;
  acceptButton.hidden = true;
  status.textContent = "অপর ব্যক্তি চ্যাট ছেড়ে চলে গেছেন।";
});

imageButton.disabled = true;
acceptButton.hidden = true;
