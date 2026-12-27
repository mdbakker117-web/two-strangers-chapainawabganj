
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
  img.alt = "পাঠানো ছবি";

  item.append(bold, img);
  $("chatLog").appendChild(item);
}

function updateStatus(data) {
  imageUnlocked = data.imageUnlocked;
  $("counter").textContent = `মেসেজ: ${data.count}/২০`;
  $("imageButton").disabled = !imageUnlocked;

  $("status").textContent = imageUnlocked
    ? "ছবি পাঠানোর সুবিধা চালু হয়েছে!"
    : `আর ${20 - data.count}টি মেসেজ হলে ছবি পাঠানো যাবে।`;
}

// বয়স যাচাইয়ের কোনো ব্যবস্থা নেই।

$("startBtn").onclick = () => {
  if (!$("profileName").value.trim() ||
      !$("profileUsername").value.trim() ||
      !$("profileGender").value) {
    alert("আগে প্রোফাইল পূরণ করে প্রোফাইল সংরক্ষণ করুন।");
    return;
  }

  $("chatLog").innerHTML = "";
  connected = false;
  $("status").textContent = "একজন অপরিচিত মানুষকে খোঁজা হচ্ছে...";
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
    alert("ছবির আকার ১.৪ MB-এর কম হতে হবে।");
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
  $("status").textContent = "অন্য একজনের জন্য অপেক্ষা করুন...";
});

socket.on("partner-found", () => {
  connected = true;
  $("status").textContent = "সংযুক্ত হয়েছেন! এখন চ্যাট করতে পারেন।";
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
  $("status").textContent = "অপরজন চ্যাট ছেড়ে চলে গেছেন।";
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
    alert("নাম, ইউজারনেম ও লিঙ্গ পূরণ করুন।");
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
    .then(() => alert("ইউজার আইডি কপি হয়েছে!"))
    .catch(() => alert("কপি করা যায়নি।"));
};

$("addFriend").onclick = () => {
  const id = $("friendUserId").value.trim();
  if (!id) return alert("ইউজার আইডি লিখুন।");

  socket.emit("send-friend-request", id);
};

$("friendButton").onclick = () => {
  if (!connected) return alert("আগে একজন অপরিচিত মানুষের সঙ্গে যুক্ত হন।");

  alert("ড্যাশবোর্ড থেকে বন্ধুর ইউজার আইডি দিয়ে অনুরোধ পাঠান।");
};

socket.on("profile-saved", profile => {
  $("myName").textContent = profile.name;
  $("myUsername").textContent = "@" + profile.username;
  $("myGender").textContent = profile.gender;
  $("myBio").textContent = profile.bio || "কোনো পরিচিতি নেই";
});

socket.on("my-friends", friends => {
  $("friendList").innerHTML = "";

  if (!friends.length) {
    $("friendList").textContent = "এখনো কোনো বন্ধু নেই।";
    return;
  }

  friends.forEach(friend => {
    const row = document.createElement("div");
    row.className = "friend-item";

    const name = document.createElement("span");
    name.textContent =
      friend.name + " · " + friend.gender + " · " + friend.username;

    const remove = document.createElement("button");
    remove.textContent = "বন্ধু সরান";
    remove.onclick = () =>
      socket.emit("remove-friend", friend.userId);

    row.append(name, remove);
    $("friendList").appendChild(row);
  });
});

socket.on("my-requests", requests => {
  $("requestList").innerHTML = "";

  if (!requests.length) {
    $("requestList").textContent = "নতুন কোনো অনুরোধ নেই।";
    return;
  }

  requests.forEach(person => {
    const row = document.createElement("div");
    row.className = "friend-item";

    const name = document.createElement("span");
    name.textContent = person.name + " · " + person.gender;

    const accept = document.createElement("button");
    accept.textContent = "গ্রহণ করুন";
    accept.onclick = () =>
      socket.emit("accept-friend-request", person.userId);

    const reject = document.createElement("button");
    reject.textContent = "বাতিল করুন";
    reject.onclick = () =>
      socket.emit("reject-friend-request", person.userId);

    row.append(name, accept, reject);
    $("requestList").appendChild(row);
  });
});

socket.on("friend-request-sent", () => {
  alert("বন্ধুত্বের অনুরোধ পাঠানো হয়েছে!");
});

socket.on("new-friend-request", person => {
  alert(person.name + " আপনাকে বন্ধুত্বের অনুরোধ পাঠিয়েছেন!");

  socket.emit("save-profile", {
    userId: myUserId,
    name: localStorage.getItem("profileName") || "",
    username: localStorage.getItem("profileUsername") || "",
    gender: localStorage.getItem("profileGender") || "",
    bio: localStorage.getItem("profileBio") || ""
  });
});

socket.on("friend-request-accepted", person => {
  alert(person.name + " আপনার বন্ধুত্বের অনুরোধ গ্রহণ করেছেন!");
});

$("blockBtn").onclick = () => {
  if (confirm("আপনি কি এই ব্যক্তিকে ব্লক করতে চান?")) {
    socket.emit("block-partner");
  }
};

$("reportBtn").onclick = () => {
  socket.emit("report-partner");
};

socket.on("report-received", message => alert(message));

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
