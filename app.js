
import {
  auth,
  db,
  collection,
  doc,
  getDocs,
  setDoc,
  addDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from "./firebase.js";

const $ = id => document.getElementById(id);

let statusListener = null;
let currentStatuses = [];
let userNames = {};

const communityList = $("communityList");
const groupButton = document.createElement("button");

groupButton.id = "createGroupBtn";
groupButton.textContent = "＋ Create Group";

if (communityList) {
  communityList.before(groupButton);
}

groupButton.onclick = createGroup;

// GROUP CREATION
async function createGroup() {
  const user = auth.currentUser;

  if (!user || !user.emailVerified) {
    alert("Please login first.");
    return;
  }

  const groupName = prompt("Enter group name:");
  if (!groupName || !groupName.trim()) return;

  const usernames = prompt(
    "Enter at least 2 friends' usernames separated by commas:"
  );

  if (!usernames) return;

  const usernameList = [
    ...new Set(
      usernames.split(",")
        .map(name => name.trim().toLowerCase())
        .filter(Boolean)
    )
  ];

  if (usernameList.length < 2) {
    alert("Add at least 2 different friends.");
    return;
  }

  try {
    const participants = [user.uid];
    const memberProfiles = {};

    const ownQuery = await getDocs(query(
      collection(db, "users"),
      where("uid", "==", user.uid)
    ));

    if (ownQuery.empty) {
      alert("Your profile was not found.");
      return;
    }

    const ownProfile = ownQuery.docs[0].data();

    memberProfiles[user.uid] = {
      name: ownProfile.name,
      username: ownProfile.username
    };

    for (const username of usernameList) {
      const result = await getDocs(query(
        collection(db, "users"),
        where("username", "==", username)
      ));

      if (result.empty) {
        alert("User not found: " + username);
        return;
      }

      const friend = result.docs[0].data();

      if (friend.uid !== user.uid &&
          !participants.includes(friend.uid)) {
        participants.push(friend.uid);

        memberProfiles[friend.uid] = {
          name: friend.name,
          username: friend.username
        };
      }
    }

    if (participants.length < 3) {
      alert("A group needs at least 3 members.");
      return;
    }

    const groupRef = doc(collection(db, "chats"));

    await setDoc(groupRef, {
      name: groupName.trim(),
      participants,
      memberProfiles,
      adminId: user.uid,
      isGroup: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    alert("Group created successfully!");

  } catch (error) {
    alert("Group creation failed: " + error.message);
  }
}

// STATUS CHARACTER COUNT
const statusText = $("statusText");
const charCount = $("statusCharCount");

if (statusText && charCount) {
  statusText.addEventListener("input", () => {
    charCount.textContent =
      statusText.value.length + "/500";
  });
}

// LOAD USER NAMES
async function loadUserNames() {
  userNames = {};

  const result = await getDocs(collection(db, "users"));

  result.forEach(item => {
    const data = item.data();
    userNames[data.uid] = data.name || "User";
  });
}

// CREATE STATUS
const publishButton = $("publishStatusBtn");

if (publishButton) {
  publishButton.onclick = async () => {
    const user = auth.currentUser;
    const text = statusText?.value.trim();

    if (!user || !user.emailVerified) {
      return showMessage("Please login first.");
    }

    if (!text) {
      return showMessage("Write something first.");
    }

    if (text.length > 500) {
      return showMessage("Maximum 500 characters.");
    }

    publishButton.disabled = true;

    try {
      await addDoc(collection(db, "statuses"), {
        userId: user.uid,
        text: text,
        createdAt: serverTimestamp(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      });

      statusText.value = "";
      if (charCount) charCount.textContent = "0/500";

      showMessage("Status shared successfully!");

    } catch (error) {
      showMessage("Status failed: " + error.message);
    } finally {
      publishButton.disabled = false;
    }
  };
}

// STATUS LISTENER
function loadStatuses(user) {
  if (statusListener) statusListener();

  const activeStatuses = query(
    collection(db, "statuses"),
    where("expiresAt", ">", new Date())
  );

  statusListener = onSnapshot(
    activeStatuses,
    async snapshot => {
      currentStatuses = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      try {
        await loadUserNames();
        renderStatuses(user);
      } catch (error) {
        showMessage(error.message);
      }
    },
    error => showMessage("Status loading failed: " + error.message)
  );
}

// SHOW STATUSES
function renderStatuses(user) {
  const myList = $("myStatusList");
  const friendList = $("friendStatusList");

  if (!myList || !friendList) return;

  myList.innerHTML = "";
  friendList.innerHTML = "";

  const mine = currentStatuses.filter(
    item => item.userId === user.uid
  );

  const friends = currentStatuses.filter(
    item => item.userId !== user.uid
  );

  if (mine.length === 0) {
    myList.innerHTML =
      '<p class="status-empty">You have no active status.</p>';
  }

  mine.sort((a, b) =>
    (b.createdAt?.toMillis?.() || 0) -
    (a.createdAt?.toMillis?.() || 0)
  );

  mine.forEach(item => {
    const card = document.createElement("div");
    card.className = "status-item";

    const title = document.createElement("strong");
    title.textContent = "My Status";

    const message = document.createElement("p");
    message.textContent = item.text;

    const time = document.createElement("small");
    time.textContent = "Expires in 24 hours";

    const remove = document.createElement("button");
    remove.className = "status-delete-btn";
    remove.textContent = "Delete";

    remove.onclick = async () => {
      if (!confirm("Delete this status?")) return;

      try {
        await deleteDoc(doc(db, "statuses", item.id));
        showMessage("Status deleted.");
      } catch (error) {
        showMessage(error.message);
      }
    };

    card.append(title, message, time, remove);
    myList.appendChild(card);
  });

  if (friends.length === 0) {
    friendList.innerHTML =
      '<p class="status-empty">No friends have shared updates yet.</p>';
  }

  friends.sort((a, b) =>
    (b.createdAt?.toMillis?.() || 0) -
    (a.createdAt?.toMillis?.() || 0)
  );

  friends.forEach(item => {
    const card = document.createElement("div");
    card.className = "status-item";

    const title = document.createElement("strong");
    title.className = "status-name";
    title.textContent = userNames[item.userId] || "Friend";

    const message = document.createElement("p");
    message.textContent = item.text;

    const time = document.createElement("small");
    time.textContent = "Status update";

    card.append(title, message, time);
    friendList.appendChild(card);
  });
}

// NAVIGATION
function showMessage(message) {
  const box = $("appToast");

  if (box) {
    box.textContent = message;
    box.style.display = "block";

    setTimeout(() => {
      box.style.display = "none";
    }, 3000);
  } else {
    alert(message);
  }
}

function changeTab(tab) {
  const chatList = $("chatList");
  const updates = $("updatesPanel");
  const groups = $("communityList");
  const newChat = $("newChatBtn");

  if (tab === "settings") {
    $("settingsScreen").classList.add("active");
    document.querySelectorAll(".screen").forEach(screen => {
      if (screen.id !== "settingsScreen") {
        screen.classList.remove("active");
      }
    });
    return;
  }

  if (tab === "calls") {
    showMessage("Calls feature is coming soon.");
    return;
  }

  document.querySelectorAll(".screen").forEach(screen => {
    screen.classList.toggle(
      "active",
      screen.id === "homeScreen"
    );
  });

  if (chatList) chatList.style.display =
    tab === "chats" ? "block" : "none";

  if (updates) updates.style.display =
    tab === "updates" ? "block" : "none";

  if (groups) groups.style.display =
    tab === "groups" ? "block" : "none";

  if (newChat) newChat.style.display =
    tab === "chats" ? "block" : "none";

  if (groupButton) groupButton.style.display =
    tab === "groups" ? "block" : "none";

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.tab === tab
    );
  });
}

// Capture navigation before old placeholder handlers
document.addEventListener("click", event => {
  const button = event.target.closest("[data-tab]");
  if (!button) return;

  event.preventDefault();
  event.stopImmediatePropagation();

  changeTab(button.dataset.tab);
}, true);

// AUTH STATUS LISTENER
import { onAuthStateChanged } from "./firebase.js";

onAuthStateChanged(auth, user => {
  if (user && user.emailVerified) {
    loadStatuses(user);
  } else {
    if (statusListener) statusListener();
    statusListener = null;
    currentStatuses = [];
  }
});
