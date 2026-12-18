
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
  setDoc,
  getDocs,
  addDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from "./firebase.js";

const $ = id => document.getElementById(id);

let currentUser = null;
let currentProfile = null;
let currentChatId = null;
let messageListener = null;
let chatListener = null;

function toast(message) {
  const box = $("appToast");
  if (!box) return;
  box.textContent = message;
  box.style.display = "block";
  setTimeout(() => box.style.display = "none", 3000);
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(screen => {
    screen.classList.remove("active");
  });
  $(id)?.classList.add("active");
}

$("goLogin").onclick = () => showScreen("loginScreen");
$("goSignup").onclick = () => showScreen("signupScreen");
$("signupBack").onclick = () => showScreen("welcomeScreen");
$("loginBack").onclick = () => showScreen("welcomeScreen");
$("backHome").onclick = () => showScreen("homeScreen");
$("settingsBack").onclick = () => showScreen("homeScreen");

$("signupBtn").onclick = async () => {
  const name = $("signupName").value.trim();
  const username = $("signupUsername").value.trim().toLowerCase();
  const email = $("signupEmail").value.trim();
  const password = $("signupPassword").value;

  if (!name || !username || !email || !password) {
    return toast("Please fill in all fields.");
  }

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return toast("Username must be 3-20 letters, numbers or _");
  }

  if (password.length < 6) {
    return toast("Password must be at least 6 characters.");
  }

  try {
    const credential = await createUserWithEmailAndPassword(
      auth, email, password
    );

    const existing = await getDocs(query(
      collection(db, "users"),
      where("username", "==", username)
    ));

    if (!existing.empty) {
      toast("Username already taken. Please contact support.");
      await signOut(auth);
      return;
    }

    await setDoc(doc(db, "users", credential.user.uid), {
      uid: credential.user.uid,
      name,
      username,
      email,
      createdAt: serverTimestamp()
    });

    await sendEmailVerification(credential.user);
    toast("Verification email sent.");
    showScreen("verifyScreen");

  } catch (error) {
    toast(error.message);
  }
};

$("loginBtn").onclick = async () => {
  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  if (!email || !password) return toast("Enter email and password.");

  try {
    const result = await signInWithEmailAndPassword(auth, email, password);

    if (!result.user.emailVerified) {
      await signOut(auth);
      toast("Please verify your email first.");
      showScreen("verifyScreen");
    }
  } catch (error) {
    toast(error.message);
  }
};

$("forgotBtn").onclick = async () => {
  const email = $("loginEmail").value.trim();
  if (!email) return toast("Enter your email first.");

  try {
    await sendPasswordResetEmail(auth, email);
    toast("Password reset email sent.");
  } catch (error) {
    toast(error.message);
  }
};

$("resendVerify").onclick = async () => {
  if (!auth.currentUser) return toast("Please login again.");
  try {
    await sendEmailVerification(auth.currentUser);
    toast("Verification email sent.");
  } catch (error) {
    toast(error.message);
  }
};

$("checkVerify").onclick = async () => {
  if (!auth.currentUser) return toast("Please login again.");
  try {
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified) {
      location.reload();
    } else {
      toast("Email is not verified yet.");
    }
  } catch (error) {
    toast(error.message);
  }
};

async function loadProfile() {
  const snap = await getDocs(query(
    collection(db, "users"),
    where("uid", "==", currentUser.uid)
  ));

  if (snap.empty) {
    toast("Profile not found.");
    return;
  }

  currentProfile = snap.docs[0].data();

  $("profileName").textContent = currentProfile.name || "";
  $("profileUsername").textContent =
    "@" + (currentProfile.username || "");
}

function loadChatList() {
  if (chatListener) chatListener();

  chatListener = onSnapshot(
    query(
      collection(db, "chats"),
      where("participants", "array-contains", currentUser.uid)
    ),
    snapshot => {
      $("chatList").innerHTML = "";

      snapshot.forEach(item => {
        const data = item.data();
        const otherId = data.participants.find(
          id => id !== currentUser.uid
        );

        const row = document.createElement("div");
        row.className = "chat-item";
        row.textContent =
          data.memberProfiles?.[otherId]?.name ||
          data.name ||
          "Chat";

        row.onclick = () => openChat(item.id, row.textContent);
        $("chatList").appendChild(row);
      });
    },
    error => toast(error.message)
  );
}

async function findFriend() {
  const username = $("friendSearch").value.trim().toLowerCase();
  if (!username) return toast("Enter a username.");

  try {
    const result = await getDocs(query(
      collection(db, "users"),
      where("username", "==", username)
    ));

    if (result.empty) return toast("User not found.");

    const friendDoc = result.docs[0];
    const friend = friendDoc.data();

    if (friend.uid === currentUser.uid) {
      return toast("You cannot chat with yourself.");
    }

    const existingChats = await getDocs(query(
      collection(db, "chats"),
      where("participants", "array-contains", currentUser.uid)
    ));

    let found = null;

    existingChats.forEach(item => {
      const data = item.data();
      if (
        data.participants.length === 2 &&
        data.participants.includes(friend.uid)
      ) {
        found = item.id;
      }
    });

    if (found) {
      openChat(found, friend.name);
      return;
    }

    const chatRef = doc(collection(db, "chats"));

    await setDoc(chatRef, {
      participants: [currentUser.uid, friend.uid],
      memberProfiles: {
        [currentUser.uid]: {
          name: currentProfile.name,
          username: currentProfile.username
        },
        [friend.uid]: {
          name: friend.name,
          username: friend.username
        }
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    openChat(chatRef.id, friend.name);

  } catch (error) {
    toast(error.message);
  }
}

$("newChatBtn").onclick = findFriend;

async function openChat(chatId, friendName) {
  currentChatId = chatId;

  $("chatFriendName").textContent = friendName || "Chat";
  $("chatFriendStatus").textContent = "";
  $("messages").innerHTML = "";

  showScreen("chatScreen");

  if (messageListener) messageListener();

  messageListener = onSnapshot(
    query(
      collection(db, "chats", chatId, "messages")
    ),
    snapshot => {
      $("messages").innerHTML = "";

      const messages = snapshot.docs.sort((a, b) => {
        const first = a.data().createdAt?.toMillis?.() || 0;
        const second = b.data().createdAt?.toMillis?.() || 0;
        return first - second;
      });

      messages.forEach(item => {
        const data = item.data();
        const bubble = document.createElement("div");

        bubble.className = "message" +
          (data.senderId === currentUser.uid ? " own" : "");

        bubble.textContent = data.text || "";
        $("messages").appendChild(bubble);
      });

      $("messages").scrollTop = $("messages").scrollHeight;
    },
    error => toast(error.message)
  );
}

window.openChat = openChat;

async function sendMessage() {
  const text = $("messageInput").value.trim();

  if (!text || !currentChatId) return;

  try {
    await addDoc(
      collection(db, "chats", currentChatId, "messages"),
      {
        text,
        senderId: currentUser.uid,
        kind: "text",
        createdAt: serverTimestamp()
      }
    );

    await updateDoc(doc(db, "chats", currentChatId), {
      lastMessage: text,
      updatedAt: serverTimestamp()
    });

    $("messageInput").value = "";

  } catch (error) {
    toast(error.message);
  }
}

$("sendBtn").onclick = sendMessage;

$("messageInput").addEventListener("keydown", event => {
  if (event.key === "Enter") sendMessage();
});

$("menuBtn").onclick = () => showScreen("settingsScreen");

$("logoutBtn").onclick = async () => {
  try {
    await signOut(auth);
    location.reload();
  } catch (error) {
    toast(error.message);
  }
};

onAuthStateChanged(auth, async user => {
  if (!user) {
    currentUser = null;
    showScreen("welcomeScreen");
    return;
  }

  if (!user.emailVerified) {
    showScreen("verifyScreen");
    return;
  }

  currentUser = user;

  try {
    await loadProfile();
    loadChatList();
    showScreen("homeScreen");
  } catch (error) {
    toast(error.message);
  }
});
 
/* Bottom Navigation */

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    const tab = button.dataset.tab;

    document.querySelectorAll(".nav-item").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    if (tab === "chats") {
      $("chatList").style.display = "block";
      $("communityList").style.display = "none";
      $("newChatBtn").style.display = "block";
    }

    else if (tab === "groups") {
      $("chatList").style.display = "none";
      $("communityList").style.display = "block";
      $("newChatBtn").style.display = "none";
    }

    else if (tab === "settings") {
      showScreen("settingsScreen");
      return;
    }

    else if (tab === "updates") {
      toast("Updates feature is coming soon.");
      return;
    }

    else if (tab === "calls") {
      toast("Calls feature is coming soon.");
      return;
    }
  });
});

/* Settings Back */

$("settingsBack").onclick = () => {
  showScreen("homeScreen");
};

