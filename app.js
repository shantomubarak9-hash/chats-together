
import {
  auth,
  db,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "./firebase.js";

const $ = id => document.getElementById(id);

let currentUser = null;
let currentProfile = null;
let activeChatId = null;
let activeFriend = null;
let chatListener = null;
let messageListener = null;
let allChats = [];
let allMessages = [];
let replyTo = null;
let searchRequest = 0;

// NOTIFICATION
function notify(message) {
  const box = $("appToast");

  if (!box) {
    alert(message);
    return;
  }

  box.textContent = message;
  box.style.display = "block";

  setTimeout(() => {
    box.style.display = "none";
  }, 3000);
}

// SCREEN
function showScreen(id) {
  document.querySelectorAll(".screen").forEach(screen => {
    screen.classList.toggle("active", screen.id === id);
  });
}

// USERNAME
function cleanUsername(value) {
  return value.trim().toLowerCase().replace(/^@/, "");
}

// WELCOME
$("goLogin")?.addEventListener("click", () => {
  showScreen("loginScreen");
});

$("goSignup")?.addEventListener("click", () => {
  showScreen("signupScreen");
});

$("loginBack")?.addEventListener("click", () => {
  showScreen("welcomeScreen");
});

$("signupBack")?.addEventListener("click", () => {
  showScreen("welcomeScreen");
});

// SIGNUP
$("signupBtn")?.addEventListener("click", async () => {
  const name = $("signupName")?.value.trim();
  const username = cleanUsername($("signupUsername")?.value || "");
  const email = $("signupEmail")?.value.trim().toLowerCase();
  const password = $("signupPassword")?.value;

  if (!name || !username || !email || !password) {
    return notify("Please fill in all fields.");
  }

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return notify("Username must be 3-20 letters, numbers or underscores.");
  }

  if (password.length < 6) {
    return notify("Password must contain at least 6 characters.");
  }

  const button = $("signupBtn");
  if (button) button.disabled = true;

  try {
    const usernameQuery = await getDocs(query(
      collection(db, "users"),
      where("username", "==", username)
    ));

    if (!usernameQuery.empty) {
      throw new Error("This username is already taken.");
    }

    const credential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    const user = credential.user;

    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      name,
      username,
      email,
      photoURL: "",
      createdAt: serverTimestamp(),
      online: true
    });

    await sendEmailVerification(user);

    notify("Verification email sent.");
    showScreen("verifyScreen");

  } catch (error) {
    notify(error.message);
  } finally {
    if (button) button.disabled = false;
  }
});

// LOGIN
$("loginBtn")?.addEventListener("click", async () => {
  const email = $("loginEmail")?.value.trim().toLowerCase();
  const password = $("loginPassword")?.value;

  if (!email || !password) {
    return notify("Enter email and password.");
  }

  const button = $("loginBtn");
  if (button) button.disabled = true;

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    notify(error.message);
  } finally {
    if (button) button.disabled = false;
  }
});

// FORGOT PASSWORD
$("forgotBtn")?.addEventListener("click", async () => {
  const email = $("loginEmail")?.value.trim().toLowerCase();

  if (!email) {
    return notify("Enter your email first.");
  }

  try {
    await sendPasswordResetEmail(auth, email);
    notify("Password reset email sent.");
  } catch (error) {
    notify(error.message);
  }
});

// EMAIL VERIFICATION
$("resendVerify")?.addEventListener("click", async () => {
  if (!auth.currentUser) return;

  try {
    await sendEmailVerification(auth.currentUser);
    notify("Verification email sent again.");
  } catch (error) {
    notify(error.message);
  }
});

$("checkVerify")?.addEventListener("click", async () => {
  if (!auth.currentUser) return;

  try {
    await auth.currentUser.reload();

    if (auth.currentUser.emailVerified) {
      await loadProfile(auth.currentUser);
    } else {
      notify("Email is not verified yet.");
    }
  } catch (error) {
    notify(error.message);
  }
});

// LOAD PROFILE
async function loadProfile(user) {
  currentUser = user;

  const profileSnap = await getDoc(
    doc(db, "users", user.uid)
  );

  if (!profileSnap.exists()) {
    notify("Profile not found.");
    return;
  }

  currentProfile = profileSnap.data();

  showScreen("homeScreen");
  renderProfile();
  loadChats();
}

// PROFILE DISPLAY
function renderProfile() {
  if (!currentProfile) return;

  if ($("profileName")) {
    $("profileName").textContent =
      currentProfile.name || "User";
  }

  if ($("profileUsername")) {
    $("profileUsername").textContent =
      "@" + (currentProfile.username || "");
  }

  if ($("profileAvatar")) {
    $("profileAvatar").textContent =
      (currentProfile.name || "U").charAt(0).toUpperCase();
  }
}

// EDIT PROFILE
$("editProfileBtn")?.addEventListener("click", async () => {
  if (!currentUser || !currentProfile) return;

  const newName = prompt(
    "Enter your display name:",
    currentProfile.name || ""
  );

  if (!newName || !newName.trim()) return;

  try {
    await updateDoc(doc(db, "users", currentUser.uid), {
      name: newName.trim()
    });

    currentProfile.name = newName.trim();
    renderProfile();
    notify("Profile updated.");
  } catch (error) {
    notify(error.message);
  }
});

// LOGOUT
$("logoutBtn")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    notify(error.message);
  }
});

// AUTH STATE
onAuthStateChanged(auth, async user => {
  if (!user) {
    currentUser = null;
    currentProfile = null;
    activeChatId = null;
    allChats = [];
    allMessages = [];

    if (chatListener) chatListener();
    if (messageListener) messageListener();

    chatListener = null;
    messageListener = null;

    showScreen("welcomeScreen");
    return;
  }

  if (!user.emailVerified) {
    showScreen("verifyScreen");
    return;
  }

  try {
    await loadProfile(user);
  } catch (error) {
    notify("Profile loading failed: " + error.message);
  }
});

// LOAD CHATS
function loadChats() {
  if (!currentUser) return;

  if (chatListener) chatListener();

  const chatQuery = query(
    collection(db, "chats"),
    where("participants", "array-contains", currentUser.uid)
  );

  chatListener = onSnapshot(chatQuery, snapshot => {
    allChats = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    renderChats();
  }, error => {
    notify("Chat loading failed: " + error.message);
  });
}

// GET OTHER MEMBER
function getOtherMember(chat) {
  return chat.participants?.find(
    id => id !== currentUser?.uid
  );
}

// CHAT NAME
function getChatName(chat) {
  if (chat.isGroup) {
    return chat.name || "Group";
  }

  const otherId = getOtherMember(chat);
  const friend = chat.memberProfiles?.[otherId] || {};

  return friend.name || friend.username || "Friend";
}

// RENDER CHATS
function renderChats() {
  const list = $("chatList");
  if (!list || !currentUser) return;

  list.innerHTML = "";

  const search = $("friendSearch")?.value
    .trim().toLowerCase() || "";

  const filtered = allChats.filter(chat => {
    const otherId = getOtherMember(chat);
    const friend = chat.memberProfiles?.[otherId] || {};

    const name = getChatName(chat).toLowerCase();
    const username = (friend.username || "").toLowerCase();

    return (
      name.includes(search) ||
      username.includes(search)
    );
  });

  filtered.sort((a, b) =>
    (b.updatedAt?.toMillis?.() || 0) -
    (a.updatedAt?.toMillis?.() || 0)
  );

  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = search
      ? "No matching chats. Search a username above."
      : "No chats yet. Search a friend's username to start.";
    empty.style.padding = "25px";
    empty.style.textAlign = "center";
    empty.style.color = "#819087";

    list.appendChild(empty);
    return;
  }

  filtered.forEach(chat => {
    const otherId = getOtherMember(chat);
    const name = getChatName(chat);

    const item = document.createElement("button");
    item.className = "chat-list-item";
    item.type = "button";

    const avatar = document.createElement("span");
    avatar.className = "chat-avatar";
    avatar.textContent = name.charAt(0).toUpperCase();

    const details = document.createElement("span");
    details.className = "chat-info";

    const title = document.createElement("strong");
    title.textContent = name;

    const preview = document.createElement("small");
    preview.textContent = chat.lastMessage || "Start chatting";

    details.append(title, preview);
    item.append(avatar, details);

    item.addEventListener("click", () => {
      openChat(chat, otherId);
    });

    list.appendChild(item);
  });
}

// SEARCH USERS BY EXACT USERNAME
async function searchUsers(value) {
  const resultsBox = $("userSearchResults");
  if (!resultsBox || !currentUser) return;

  const username = cleanUsername(value);
  const requestNumber = ++searchRequest;

  resultsBox.innerHTML = "";

  if (username.length < 3) return;

  const loading = document.createElement("p");
  loading.textContent = "Searching...";
  loading.style.padding = "12px";
  resultsBox.appendChild(loading);

  try {
    const result = await getDocs(query(
      collection(db, "users"),
      where("username", "==", username)
    ));

    if (requestNumber !== searchRequest) return;

    resultsBox.innerHTML = "";

    const friendDoc = result.docs.find(
      item => item.id !== currentUser.uid
    );

    if (!friendDoc) {
      const empty = document.createElement("p");
      empty.textContent = "No user found with this username.";
      empty.style.padding = "12px";
      resultsBox.appendChild(empty);
      return;
    }

    const friend = friendDoc.data();

    const item = document.createElement("div");
    item.className = "user-search-item";

    const info = document.createElement("div");

    const name = document.createElement("strong");
    name.textContent = friend.name || "User";

    const handle = document.createElement("small");
    handle.textContent = "@" + (friend.username || "");

    info.append(name, handle);

    const messageButton = document.createElement("button");
    messageButton.type = "button";
    messageButton.textContent = "Message";

    messageButton.addEventListener("click", () => {
      startChatWithUser(friend);
    });

    item.append(info, messageButton);
    resultsBox.appendChild(item);

  } catch (error) {
    if (requestNumber !== searchRequest) return;

    resultsBox.innerHTML = "";

    const errorText = document.createElement("p");
    errorText.textContent = "Search failed: " + error.message;
    errorText.style.padding = "12px";

    resultsBox.appendChild(errorText);
  }
}

// SEARCH INPUT
$("friendSearch")?.addEventListener("input", event => {
  renderChats();
  searchUsers(event.target.value);
});

// CREATE OR OPEN DIRECT CHAT
async function startChatWithUser(friend) {
  if (!currentUser || !friend?.uid) return;

  if (friend.uid === currentUser.uid) {
    return notify("You cannot chat with yourself.");
  }

  try {
    const existing = allChats.find(chat =>
      !chat.isGroup &&
      chat.participants?.includes(currentUser.uid) &&
      chat.participants?.includes(friend.uid)
    );

    if (existing) {
      openChat(existing, friend.uid);
      return;
    }

    const chatRef = doc(collection(db, "chats"));

    const chatData = {
      participants: [
        currentUser.uid,
        friend.uid
      ],
      isGroup: false,
      memberProfiles: {
        [currentUser.uid]: {
          name: currentProfile.name,
          username: currentProfile.username
        },
        [friend.uid]: {
          name: friend.name || "Friend",
          username: friend.username || ""
        }
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessage: ""
    };

    await setDoc(chatRef, chatData);

    const newChat = {
      id: chatRef.id,
      ...chatData,
      memberProfiles: chatData.memberProfiles
    };

    notify("Chat created.");

    if ($("friendSearch")) {
      $("friendSearch").value = "";
    }

    if ($("userSearchResults")) {
      $("userSearchResults").innerHTML = "";
    }

    openChat(newChat, friend.uid);

  } catch (error) {
    notify("Could not start chat: " + error.message);
  }
}

// NEW CHAT BUTTON
async function startDirectChat() {
  if (!currentUser) return;

  const username = cleanUsername(
    prompt("Enter friend's username:") || ""
  );

  if (!username) return;

  if (username === currentProfile.username) {
    return notify("You cannot chat with yourself.");
  }

  try {
    const result = await getDocs(query(
      collection(db, "users"),
      where("username", "==", username)
    ));

    if (result.empty) {
      return notify("User not found.");
    }

    await startChatWithUser(result.docs[0].data());

  } catch (error) {
    notify("Could not find user: " + error.message);
  }
}

$("newChatBtn")?.addEventListener("click", startDirectChat);

// OPEN CHAT
function openChat(chat, friendId) {
  activeChatId = chat.id;
  activeFriend = chat.memberProfiles?.[friendId] || {};

  if ($("chatFriendName")) {
    $("chatFriendName").textContent = chat.isGroup
      ? chat.name || "Group"
      : activeFriend.name || "Friend";
  }

  if ($("chatFriendStatus")) {
    $("chatFriendStatus").textContent = chat.isGroup
      ? "Group conversation"
      : "Chat";
  }

  showScreen("chatScreen");
  loadMessages(chat.id);
}

// LOAD MESSAGES
function loadMessages(chatId) {
  if (messageListener) messageListener();

  allMessages = [];
  renderMessages();

  const messageQuery = query(
    collection(db, "chats", chatId, "messages"),
    orderBy("createdAt", "asc")
  );

  messageListener = onSnapshot(messageQuery, snapshot => {
    allMessages = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    renderMessages();
  }, error => {
    notify("Message loading failed: " + error.message);
  });
}

// RENDER MESSAGES
function renderMessages() {
  const box = $("messages");
  if (!box || !currentUser) return;

  box.innerHTML = "";

  allMessages.forEach(message => {
    const mine = message.senderId === currentUser.uid;

    const item = document.createElement("div");
    item.className = mine ? "message mine" : "message";

    const text = document.createElement("p");
    text.textContent = message.text || "";

    const time = document.createElement("small");
    time.textContent = message.edited ? "Edited" : "";

    item.append(text, time);

    if (mine) {
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => editMessage(message));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => deleteMessage(message));

      item.append(edit, remove);
    }

    box.appendChild(item);
  });

  box.scrollTop = box.scrollHeight;
}

// SEND MESSAGE
async function sendMessage() {
  if (!currentUser || !activeChatId) {
    return notify("Open a chat first.");
  }

  const input = $("messageInput");
  const text = input?.value.trim();

  if (!text) return;

  if (text.length > 5000) {
    return notify("Message is too long.");
  }

  const button = $("sendBtn");
  if (button) button.disabled = true;

  try {
    const messageData = {
      senderId: currentUser.uid,
      text,
      kind: "text",
      createdAt: serverTimestamp()
    };

    await addDoc(
      collection(db, "chats", activeChatId, "messages"),
      messageData
    );

    await updateDoc(doc(db, "chats", activeChatId), {
      lastMessage: text,
      updatedAt: serverTimestamp()
    });

    input.value = "";

  } catch (error) {
    notify("Message failed: " + error.message);
  } finally {
    if (button) button.disabled = false;
  }
}

$("sendBtn")?.addEventListener("click", sendMessage);

$("messageInput")?.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

// EDIT MESSAGE
async function editMessage(message) {
  const newText = prompt("Edit your message:", message.text);

  if (!newText || !newText.trim()) return;

  if (newText.trim().length > 5000) {
    return notify("Message is too long.");
  }

  try {
    await updateDoc(
      doc(db, "chats", activeChatId, "messages", message.id),
      {
        text: newText.trim(),
        edited: true,
        editedAt: serverTimestamp()
      }
    );

    notify("Message edited.");

  } catch (error) {
    notify("Edit failed: " + error.message);
  }
}

// DELETE MESSAGE
async function deleteMessage(message) {
  if (!confirm("Delete this message?")) return;

  try {
    await deleteDoc(
      doc(db, "chats", activeChatId, "messages", message.id)
    );

    notify("Message deleted.");

  } catch (error) {
    notify("Delete failed: " + error.message);
  }
}

// BACK HOME
$("backHome")?.addEventListener("click", () => {
  activeChatId = null;
  activeFriend = null;
  replyTo = null;

  if (messageListener) messageListener();
  messageListener = null;

  showScreen("homeScreen");
});

// CANCEL REPLY
$("cancelReply")?.addEventListener("click", () => {
  replyTo = null;

  if ($("replyBar")) {
    $("replyBar").hidden = true;
  }
});

// TAB NAVIGATION
function changeTab(tab) {
  if (tab === "settings") {
    showScreen("settingsScreen");
    return;
  }

  if (tab === "calls") {
    notify("Calls feature is coming soon.");
    return;
  }

  showScreen("homeScreen");

  if ($("chatList")) {
    $("chatList").style.display =
      tab === "chats" ? "block" : "none";
  }

  if ($("updatesPanel")) {
    $("updatesPanel").style.display =
      tab === "updates" ? "block" : "none";
  }

  if ($("communityList")) {
    $("communityList").style.display =
      tab === "groups" ? "block" : "none";
  }

  if ($("friendSearch")) {
    $("friendSearch").style.display =
      tab === "chats" ? "block" : "none";
  }

  if ($("userSearchResults")) {
    $("userSearchResults").style.display =
      tab === "chats" ? "" : "none";
  }

  if ($("newChatBtn")) {
    $("newChatBtn").style.display =
      tab === "chats" ? "block" : "none";
  }

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.tab === tab
    );
  });
}

// SETTINGS BACK
$("settingsBack")?.addEventListener("click", () => {
  showScreen("homeScreen");
});

// TAB BUTTONS
document.addEventListener("click", event => {
  const button = event.target.closest("[data-tab]");
  if (!button) return;

  event.preventDefault();
  event.stopImmediatePropagation();

  changeTab(button.dataset.tab);
}, true);
