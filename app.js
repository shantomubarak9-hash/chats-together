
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

// MESSAGE MENU STYLE
const messageStyle = document.createElement("style");
messageStyle.textContent = `
.message {
  position: relative;
  overflow: visible;
  margin: 10px 5px;
  padding: 10px 12px;
  border-radius: 12px;
  max-width: 85%;
  word-break: break-word;
}
.message.mine {
  margin-left: auto;
}
.message p {
  white-space: pre-wrap;
  margin: 0 25px 5px 0;
}
.message-time {
  display: block;
  font-size: 11px;
  opacity: .65;
  text-align: right;
}
.message-actions {
  display: flex;
  justify-content: flex-end;
  gap: 5px;
  margin-top: 5px;
}
.message-menu-button {
  border: 0;
  background: transparent;
  font-size: 20px;
  cursor: pointer;
  padding: 2px 8px;
}
.message-menu {
  display: none;
  position: absolute;
  z-index: 50;
  right: 5px;
  top: 35px;
  min-width: 175px;
  padding: 6px;
  background: white;
  color: #17251e;
  border-radius: 12px;
  box-shadow: 0 4px 20px #0003;
}
.message-menu.open {
  display: block;
}
.message-menu button {
  display: block;
  width: 100%;
  border: 0;
  background: transparent;
  text-align: left;
  padding: 10px;
  border-radius: 7px;
  color: inherit;
  font-size: 14px;
}
.message-menu button:active {
  background: #e8f5ee;
}
.message-menu .delete-option {
  color: #d32f2f;
}
.message-reactions {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
  margin-top: 5px;
}
.message-reactions button {
  border: 0;
  border-radius: 20px;
  padding: 3px 7px;
  background: #ffffff;
  cursor: pointer;
}
.reaction-picker {
  display: flex;
  gap: 8px;
  padding: 7px;
  background: white;
  border-radius: 25px;
  margin-top: 7px;
  box-shadow: 0 2px 8px #0002;
}
.reaction-picker button {
  border: 0;
  background: transparent;
  font-size: 21px;
  cursor: pointer;
}
.reply-preview {
  font-size: 12px;
  padding: 7px;
  background: #e8f5ee;
  border-left: 3px solid #087f5b;
  margin-bottom: 5px;
}
.pinned-label {
  font-size: 11px;
  color: #087f5b;
  margin-bottom: 5px;
}
`;
document.head.appendChild(messageStyle);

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
$("goLogin")?.addEventListener("click", () => showScreen("loginScreen"));
$("goSignup")?.addEventListener("click", () => showScreen("signupScreen"));
$("loginBack")?.addEventListener("click", () => showScreen("welcomeScreen"));
$("signupBack")?.addEventListener("click", () => showScreen("welcomeScreen"));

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
      auth, email, password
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

  if (!email || !password) return notify("Enter email and password.");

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

  if (!email) return notify("Enter your email first.");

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

  const profileSnap = await getDoc(doc(db, "users", user.uid));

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
    $("profileName").textContent = currentProfile.name || "User";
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
  return chat.participants?.find(id => id !== currentUser?.uid);
}

// CHAT NAME
function getChatName(chat) {
  if (chat.isGroup) return chat.name || "Group";

  const otherId = getOtherMember(chat);
  const friend = chat.memberProfiles?.[otherId] || {};

  return friend.name || friend.username || "Friend";
}

// RENDER CHATS
function renderChats() {
  const list = $("chatList");
  if (!list || !currentUser) return;

  list.innerHTML = "";

  const search = $("friendSearch")?.value.trim().toLowerCase() || "";

  const filtered = allChats.filter(chat => {
    const otherId = getOtherMember(chat);
    const friend = chat.memberProfiles?.[otherId] || {};

    return getChatName(chat).toLowerCase().includes(search)
      || (friend.username || "").toLowerCase().includes(search);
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

    item.addEventListener("click", () => openChat(chat, otherId));
    list.appendChild(item);
  });
}

// SEARCH USERS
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

    const friendDoc = result.docs.find(item => item.id !== currentUser.uid);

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
    messageButton.addEventListener("click", () => startChatWithUser(friend));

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
      !chat.isGroup
      && chat.participants?.includes(currentUser.uid)
      && chat.participants?.includes(friend.uid)
    );

    if (existing) {
      openChat(existing, friend.uid);
      return;
    }

    const chatRef = doc(collection(db, "chats"));

    const chatData = {
      participants: [currentUser.uid, friend.uid],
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

    if ($("friendSearch")) $("friendSearch").value = "";
    if ($("userSearchResults")) $("userSearchResults").innerHTML = "";

    openChat(newChat, friend.uid);

  } catch (error) {
    notify("Could not start chat: " + error.message);
  }
}

// NEW CHAT BUTTON
async function startDirectChat() {
  if (!currentUser) return;

  const username = cleanUsername(prompt("Enter friend's username:") || "");
  if (!username) return;

  if (username === currentProfile.username) {
    return notify("You cannot chat with yourself.");
  }

  try {
    const result = await getDocs(query(
      collection(db, "users"),
      where("username", "==", username)
    ));

    if (result.empty) return notify("User not found.");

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

// CLOSE ALL MESSAGE MENUS
function closeMessageMenus() {
  document.querySelectorAll(".message-menu.open").forEach(menu => {
    menu.classList.remove("open");
  });
}

// REPLY BAR
function showReplyBar(message) {
  replyTo = {
    id: message.id,
    text: message.text || "",
    senderId: message.senderId
  };

  const bar = $("replyBar");
  if (!bar) return;

  let preview = $("replyPreview");

  if (!preview) {
    preview = document.createElement("div");
    preview.id = "replyPreview";
    preview.className = "reply-preview";
    bar.prepend(preview);
  }

  preview.textContent = "Replying to: " + (message.text || "Message");
  bar.hidden = false;
  bar.style.display = "block";
}

// REACTION
async function reactToMessage(message, emoji) {
  if (!currentUser || !activeChatId) return;

  try {
    const reactions = { ...(message.reactions || {}) };

    if (reactions[currentUser.uid] === emoji) {
      delete reactions[currentUser.uid];
    } else {
      reactions[currentUser.uid] = emoji;
    }

    await updateDoc(
      doc(db, "chats", activeChatId, "messages", message.id),
      { reactions }
    );

  } catch (error) {
    notify("Reaction failed: " + error.message);
  }
}

// COPY MESSAGE
async function copyMessage(message) {
  const text = message.text || "";

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }

    notify("Message copied.");
  } catch (error) {
    notify("Could not copy message.");
  }
}

// PIN / UNPIN
async function togglePinMessage(message) {
  try {
    const pinned = !message.isPinned;

    await updateDoc(
      doc(db, "chats", activeChatId, "messages", message.id),
      {
        isPinned: pinned,
        pinnedBy: pinned ? currentUser.uid : null,
        pinnedAt: pinned ? serverTimestamp() : null
      }
    );

    notify(pinned ? "Message pinned." : "Message unpinned.");

  } catch (error) {
    notify("Pin failed: " + error.message);
  }
}

// TRANSLATE
function translateMessage(message) {
  const text = message.text || "";

  if (!text) return notify("Nothing to translate.");

  const url =
    "https://translate.google.com/?sl=auto&tl=bn&text="
    + encodeURIComponent(text)
    + "&op=translate";

  window.open(url, "_blank");
}

// FORWARD
async function forwardMessage(message) {
  const availableChats = allChats.filter(chat => chat.id !== activeChatId);

  if (!availableChats.length) {
    return notify("No other chat available.");
  }

  const choices = availableChats.map((chat, index) =>
    `${index + 1}. ${getChatName(chat)}`
  ).join("\n");

  const answer = prompt(
    "Choose a chat number to forward:\n\n" + choices
  );

  if (!answer) return;

  const index = Number(answer) - 1;

  if (!Number.isInteger(index) || !availableChats[index]) {
    return notify("Invalid chat number.");
  }

  const targetChat = availableChats[index];

  try {
    await addDoc(
      collection(db, "chats", targetChat.id, "messages"),
      {
        senderId: currentUser.uid,
        text: message.text || "",
        kind: "text",
        forwarded: true,
        createdAt: serverTimestamp()
      }
    );

    await updateDoc(doc(db, "chats", targetChat.id), {
      lastMessage: message.text || "Forwarded message",
      updatedAt: serverTimestamp()
    });

    notify("Message forwarded.");

  } catch (error) {
    notify("Forward failed: " + error.message);
  }
}

// EDIT MESSAGE
async function editMessage(message) {
  const newText = prompt("Edit your message:", message.text || "");

  if (newText === null || !newText.trim()) return;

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

// DELETE FOR ME
async function deleteForMe(message) {
  try {
    const hiddenFor = [...(message.hiddenFor || [])];

    if (hiddenFor.includes(currentUser.uid)) return;

    hiddenFor.push(currentUser.uid);

    await updateDoc(
      doc(db, "chats", activeChatId, "messages", message.id),
      { hiddenFor }
    );

    notify("Message deleted for you.");

  } catch (error) {
    notify("Delete failed: " + error.message);
  }
}

// DELETE FOR EVERYONE
async function deleteForEveryone(message) {
  if (message.senderId !== currentUser.uid) {
    return notify("You can only delete your own message for everyone.");
  }

  if (!confirm("Delete this message for everyone?")) return;

  try {
    await deleteDoc(
      doc(db, "chats", activeChatId, "messages", message.id)
    );

    notify("Message deleted for everyone.");

  } catch (error) {
    notify("Delete failed: " + error.message);
  }
}

// MESSAGE MENU
function createMessageMenu(message, mine) {
  const menu = document.createElement("div");
  menu.className = "message-menu";

  const options = [
    ["Copy", () => copyMessage(message)],
    [message.isPinned ? "Unpin" : "Pin", () => togglePinMessage(message)],
    ["Translate", () => translateMessage(message)],
    ["Forward", () => forwardMessage(message)],
    ["Reply", () => showReplyBar(message)]
  ];

  if (mine) {
    options.push(["Edit", () => editMessage(message)]);
  }

  options.push(["Delete for me", () => deleteForMe(message)]);

  if (mine) {
    options.push(["Delete for everyone", () => deleteForEveryone(message)]);
  }

  options.forEach(([label, action]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;

    if (label.toLowerCase().includes("delete")) {
      button.className = "delete-option";
    }

    button.addEventListener("click", event => {
      event.stopPropagation();
      closeMessageMenus();
      action();
    });

    menu.appendChild(button);
  });

  return menu;
}

// RENDER MESSAGES
function renderMessages() {
  const box = $("messages");
  if (!box || !currentUser) return;

  box.innerHTML = "";

  allMessages.forEach(message => {
    if (message.hiddenFor?.includes(currentUser.uid)) return;

    const mine = message.senderId === currentUser.uid;

    const item = document.createElement("div");
    item.className = mine ? "message mine" : "message";

    if (message.isPinned) {
      const pinned = document.createElement("div");
      pinned.className = "pinned-label";
      pinned.textContent = "📌 Pinned message";
      item.appendChild(pinned);
    }

    if (message.forwarded) {
      const forwarded = document.createElement("small");
      forwarded.textContent = "↗ Forwarded";
      forwarded.style.display = "block";
      item.appendChild(forwarded);
    }

    if (message.replyToText) {
      const replyPreview = document.createElement("div");
      replyPreview.className = "reply-preview";
      replyPreview.textContent = "↩ " + message.replyToText;
      item.appendChild(replyPreview);
    }

    const text = document.createElement("p");
    text.textContent = message.text || "";
    item.appendChild(text);

    const time = document.createElement("small");
    time.className = "message-time";
    time.textContent = message.edited ? "Edited" : "";
    item.appendChild(time);

    // THREE DOTS
    const actions = document.createElement("div");
    actions.className = "message-actions";

    const more = document.createElement("button");
    more.type = "button";
    more.className = "message-menu-button";
    more.textContent = "⋮";
    more.setAttribute("aria-label", "Message options");

    const menu = createMessageMenu(message, mine);

    more.addEventListener("click", event => {
      event.stopPropagation();

      const wasOpen = menu.classList.contains("open");
      closeMessageMenus();

      if (!wasOpen) menu.classList.add("open");
    });

    actions.appendChild(more);
    item.append(actions, menu);

    // EMOJI REACTIONS
    const picker = document.createElement("div");
    picker.className = "reaction-picker";

    ["👍", "❤️", "😂", "😮", "😢", "🙏"].forEach(emoji => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = emoji;
      button.setAttribute("aria-label", "React " + emoji);

      button.addEventListener("click", () => {
        reactToMessage(message, emoji);
      });

      picker.appendChild(button);
    });

    item.appendChild(picker);

    const reactions = message.reactions || {};
    const reactionEntries = Object.entries(reactions);

    if (reactionEntries.length) {
      const reactionBox = document.createElement("div");
      reactionBox.className = "message-reactions";

      const counts = {};

      reactionEntries.forEach(([, emoji]) => {
        counts[emoji] = (counts[emoji] || 0) + 1;
      });

      Object.entries(counts).forEach(([emoji, count]) => {
        const reaction = document.createElement("button");
        reaction.type = "button";
        reaction.textContent = `${emoji} ${count}`;
        reaction.addEventListener("click", () => {
          reactToMessage(message, emoji);
        });
        reactionBox.appendChild(reaction);
      });

      item.appendChild(reactionBox);
    }

    box.appendChild(item);
  });

  box.scrollTop = box.scrollHeight;
}

// CLOSE MENU WHEN CLICKING OUTSIDE
document.addEventListener("click", event => {
  if (!event.target.closest(".message-menu")
      && !event.target.closest(".message-menu-button")) {
    closeMessageMenus();
  }
});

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

    if (replyTo) {
      messageData.replyToId = replyTo.id;
      messageData.replyToText = replyTo.text;
      messageData.replyToSender = replyTo.senderId;
    }

    await addDoc(
      collection(db, "chats", activeChatId, "messages"),
      messageData
    );

    await updateDoc(doc(db, "chats", activeChatId), {
      lastMessage: text,
      updatedAt: serverTimestamp()
    });

    input.value = "";
    replyTo = null;

    if ($("replyBar")) {
      $("replyBar").hidden = true;
      $("replyBar").style.display = "none";
    }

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
    $("replyBar").style.display = "none";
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
    $("chatList").style.display = tab === "chats" ? "block" : "none";
  }

  if ($("updatesPanel")) {
    $("updatesPanel").style.display = tab === "updates" ? "block" : "none";
  }

  if ($("communityList")) {
    $("communityList").style.display = tab === "groups" ? "block" : "none";
  }

  if ($("friendSearch")) {
    $("friendSearch").style.display = tab === "chats" ? "block" : "none";
  }

  if ($("userSearchResults")) {
    $("userSearchResults").style.display = tab === "chats" ? "" : "none";
  }

  if ($("newChatBtn")) {
    $("newChatBtn").style.display = tab === "chats" ? "block" : "none";
  }

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.tab === tab);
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
