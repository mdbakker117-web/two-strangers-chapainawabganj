
const socket = io();

const $ = id => document.getElementById(id);

let connected = false;
let imageUnlocked = false;
let myUserId = localStorage.getItem("strangerUserId");

if (!myUserId) {
  myUserId = "user_" + crypto.randomUUID();
  localStorage.setItem("strangerUserId", myUserId);
}

$("year").textContent = new Date().getFullYear();
$("myUserId").textContent = myUserId;

function addText(sender, message) {
  const item = document.createElement("div");
  item.className = "message";

  const bold = document.createElement("b");
  bold.textContent = sender + ": ";

  const text = document.createElement("span");
  text.textContent = message;

  item.append(bold, text);
  $("chatLog").appendChild(item);
  $("chatLog").scrollTop = $("chatLog").scrollHeight;
}

function addImage(sender, image) {
  const item = document.createElement("div");
  item.className = "message";

  const bold = document.createElement("b");
  bold.textContent = sender;

  const img = document.createElement("img");
  img.src = image;
  img.alt = "Shared photo";

  item.append(bold, img);
  $("chatLog").appendChild(item);
}

function updateStatus(data) {
  imageUnlocked = data.imageUnlocked;
  $("counter").textContent = `Messages: ${data.count}/20`;
  $("imageButton").disabled = !imageUnlocked;

  $("status").textContent = imageUnlocked
    ? "Photo sharing unlocked!"
    : `আর ${20 - data.count}টি মেসেজ হলে ছবি পাঠানো যাবে।`;
}

$("confirmAge").onclick = () => {
  localStorage.setItem("ageConfirmed", "true");
  $("ageModal").style.display = "none";
};

$("declineAge").onclick = () => {
  $("ageModal").querySelector(".modal-box").innerHTML =
    "<h2>Access unavailable</h2><p>This service is for adults aged 18 and over.</p>";
};

$("ageModal").style.display =
  localStorage.getItem("ageConfirmed") === "true" ? "none" : "flex";

$("startBtn").onclick = () => {
  if (!$("profileName").value.trim() ||
      !$("profileUsername").value.trim() ||
      !$("profileGender").value) {
    alert("আগে Profile পূরণ করে Save Profile চাপুন।");
    return;
  }

  $("chatLog").innerHTML = "";
  connected = false;
  $("status").textContent = "Finding a stranger...";
  socket.emit("find-partner");
};

$("nextBtn").onclick = () => {
  socket.emit("next-partner");
  $("chatLog").innerHTML = "";
  socket.emit("find-partner");
};

$("leaveBtn").onclick = () => {
  socket.emit("next-partner");
};

$("sendBtn").onclick = sendMessage;

$("messageInput").addEventListener("keydown", e => {
  if (e.key === "Enter") sendMessage();
});

function sendMessage() {
  const message = $("messageInput").value.trim();

  if (!connected || !message) return;

  socket.emit("text-message", message);
  $("messageInput").value = "";
}

$("imageButton").onclick = () => {
  if (!imageUnlocked) return;
  $("imageInput").click();
};

$("imageInput").onchange = () => {
  const file = $("imageInput").files[0];
  if (!file) return;

  if (!file.type.match(/^image\/(jpeg|png|webp)$/)) {
    alert("JPEG, PNG অথবা WebP ছবি নির্বাচন করুন।");
    return;
  }

  if (file.size > 1.4 * 1024 * 1024) {
    alert("ছবির সাইজ ১.৪ MB-এর কম হতে হবে।");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    socket.emit("send-image", reader.result);
  };

  reader.readAsDataURL(file);
  $("imageInput").value = "";
};

socket.on("waiting", () => {
  $("status").textContent = "Waiting for another person...";
});

socket.on("partner-found", () => {
  connected = true;
  $("status").textContent = "Connected! Start chatting.";
  $("nextBtn").disabled = false;
  $("leaveBtn").disabled = false;
  $("blockBtn").disabled = false;
  $("reportBtn").disabled = false;
});

socket.on("chat-status", updateStatus);

socket.on("new-message", data => {
  addText(data.sender, data.message);
});

socket.on("new-image", data => {
  addImage(data.sender, data.image);
});

socket.on("image-error", message => alert(message));

socket.on("partner-left", () => {
  connected = false;
  imageUnlocked = false;
  $("imageButton").disabled = true;
  $("nextBtn").disabled = true;
  $("leaveBtn").disabled = true;
  $("blockBtn").disabled = true;
  $("reportBtn").disabled = true;
  $("status").textContent = "Partner left the chat.";
});

$("saveProfile").onclick = saveProfile;

function saveProfile() {
  const profile = {
    userId: myUserId,
    name: $("profileName").value.trim(),
    username: $("profileUsername").value.trim(),
    gender: $("profileGender").value,
    bio: $("profileBio").value.trim()
  };

  if (!profile.name || !profile.username || !profile.gender) {
    alert("Name, Username ও Gender পূরণ করুন।");
    return;
  }

  localStorage.setItem("profileName", profile.name);
  localStorage.setItem("profileUsername", profile.username);
  localStorage.setItem("profileGender", profile.gender);
  localStorage.setItem("profileBio", profile.bio);

  socket.emit("save-profile", profile);
}

function restoreProfile() {
  $("profileName").value = localStorage.getItem("profileName") || "";
  $("profileUsername").value = localStorage.getItem("profileUsername") || "";
  $("profileGender").value = localStorage.getItem("profileGender") || "";
  $("profileBio").value = localStorage.getItem("profileBio") || "";
}

restoreProfile();

$("copyUserId").onclick = () => {
  navigator.clipboard.writeText(myUserId)
    .then(() => alert("User ID copied!"))
    .catch(() => alert("Copy failed."));
};

$("addFriend").onclick = () => {
  const id = $("friendUserId").value.trim();
  if (!id) return alert("User ID লিখুন।");

  socket.emit("send-friend-request", id);
};

$("friendButton").onclick = () => {
  if (!connected) return alert("আগে একজন Stranger-এর সঙ্গে যুক্ত হন।");

  // Random stranger-এর User ID এখনো server থেকে পাঠানো হয় না।
  alert("বন্ধুর User ID দিয়ে Dashboard থেকে Request পাঠান।");
};

socket.on("profile-saved", profile => {
  $("myName").textContent = profile.name;
  $("myUsername").textContent = "@" + profile.username;
  $("myGender").textContent = profile.gender;
  $("myBio").textContent = profile.bio || "No bio";
});

socket.on("my-friends", friends => {
  $("friendList").innerHTML = "";

  if (!friends.length) {
    $("friendList").textContent = "No friends yet";
    return;
  }

  friends.forEach(friend => {
    const row = document.createElement("div");
    row.className = "friend-item";

    const name = document.createElement("span");
    name.textContent =
      friend.name + " · " + friend.gender + " · " + friend.username;

    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.onclick = () =>
      socket.emit("remove-friend", friend.userId);

    row.append(name, remove);
    $("friendList").appendChild(row);
  });
});

socket.on("my-requests", requests => {
  $("requestList").innerHTML = "";

  if (!requests.length) {
    $("requestList").textContent = "No new requests";
    return;
  }

  requests.forEach(person => {
    const row = document.createElement("div");
    row.className = "friend-item";

    const name = document.createElement("span");
    name.textContent = person.name + " · " + person.gender;

    const accept = document.createElement("button");
    accept.textContent = "Accept";
    accept.onclick = () =>
      socket.emit("accept-friend-request", person.userId);

    const reject = document.createElement("button");
    reject.textContent = "Reject";
    reject.onclick = () =>
      socket.emit("reject-friend-request", person.userId);

    row.append(name, accept, reject);
    $("requestList").appendChild(row);
  });
});

socket.on("friend-request-sent", () => {
  alert("Friend Request sent!");
});

socket.on("new-friend-request", person => {
  alert(person.name + " sent you a Friend Request!");
  socket.emit("save-profile", {
    userId: myUserId,
    name: localStorage.getItem("profileName") || "",
    username: localStorage.getItem("profileUsername") || "",
    gender: localStorage.getItem("profileGender") || "",
    bio: localStorage.getItem("profileBio") || ""
  });
});

socket.on("friend-request-accepted", person => {
  alert(person.name + " accepted your request!");
});

$("blockBtn").onclick = () => {
  if (confirm("Block this partner?")) {
    socket.emit("block-partner");
  }
};

$("reportBtn").onclick = () => {
  socket.emit("report-partner");
};

socket.on("report-received", message => alert(message));

// Register the profile after the socket reconnects.
// Existing profiles can be restored on this device.
socket.on("connect", () => {
  const name = localStorage.getItem("profileName");
  const username = localStorage.getItem("profileUsername");
  const gender = localStorage.getItem("profileGender");

  if (name && username && gender) {
    socket.emit("save-profile", {
      userId: myUserId,
      name,
      username,
      gender,
      bio: localStorage.getItem("profileBio") || ""
    });
  }
});
