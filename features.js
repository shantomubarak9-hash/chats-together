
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
  onAuthStateChanged,
  serverTimestamp
} from "./firebase.js";

const $ = id => document.getElementById(id);

let statusListener = null;
let currentStatuses = [];
let userNames = {};

// MESSAGE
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

// GROUP BUTTON
const communityList = $("communityList");

if (communityList && !$("createGroupBtn")) {
  const groupButton = document.createElement("button");

  groupButton.id = "createGroupBtn";
  groupButton.textContent = "＋ Create Group";
  groupButton.className = "primary";

  communityList.before(groupButton);

  groupButton.addEventListener("click", createGroup);
}

// CREATE GROUP
async function createGroup() {
  const user = auth.currentUser;

  if (!user || !user.emailVerified) {
    return showMessage("Please login first.");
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
        .map(name => name.trim().toLowerCase().replace(/^@/, ""))
        .filter(Boolean)
    )
  ];

  if (usernameList.length < 2) {
    return showMessage("Add at least 2 different friends.");
  }

  const groupButton = $("createGroupBtn");

  if (groupButton) groupButton.disabled = true;

  try {
    const ownProfile = await getDocs(
      query(
        collection(db, "users"),
        where("uid", "==", user.uid)
      )
    );

    if (ownProfile.empty) {
      throw new Error("Your profile was not found.");
    }

    const ownData = ownProfile.docs[0].data();

    const participants = [user.uid];

    const memberProfiles = {};

    memberProfiles[user.uid] = {
      name: ownData.name || "User",
      username: ownData.username || ""
    };

    for (const username of usernameList) {
      const result = await getDocs(
        query(
          collection(db, "users"),
          where("username", "==", username)
        )
      );

      if (result.empty) {
        throw new Error("User not found: " + username);
      }

      const friend = result.docs[0].data();

      if (!friend.uid) {
        throw new Error("Invalid user profile.");
      }

      if (
        friend.uid !== user.uid &&
        !participants.includes(friend.uid)
      ) {
        participants.push(friend.uid);

        memberProfiles[friend.uid] = {
          name: friend.name || "User",
          username: friend.username || username
        };
      }
    }

    if (participants.length < 3) {
      throw new Error("A group needs at least 3 members.");
    }

    const groupRef = doc(collection(db, "chats"));

    await setDoc(groupRef, {
      name: groupName.trim(),
      participants,
      memberProfiles,
      adminId: user.uid,
      isGroup: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessage: ""
    });

    showMessage("Group created successfully!");

  } catch (error) {
    console.error("Group error:", error);
    showMessage("Group creation failed: " + error.message);

  } finally {
    if (groupButton) groupButton.disabled = false;
  }
}

// STATUS CHARACTER COUNT
const statusText = $("statusText");
const charCount = $("statusCharCount");

if (statusText && charCount) {
  statusText.addEventListener("input", () => {
    charCount.textContent = statusText.value.length + "/500";
  });
}

// LOAD USER NAMES
async function loadUserNames() {
  userNames = {};

  const result = await getDocs(collection(db, "users"));

  result.forEach(item => {
    const data = item.data();

    if (data.uid) {
      userNames[data.uid] = data.name || "User";
    }
  });
}

// PUBLISH STATUS
const publishButton = $("publishStatusBtn");

if (publishButton) {
  publishButton.addEventListener("click", async () => {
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
        text,
        createdAt: serverTimestamp(),
        expiresAt: new Date(
          Date.now() + 24 * 60 * 60 * 1000
        )
      });

      statusText.value = "";

      if (charCount) {
        charCount.textContent = "0/500";
      }

      showMessage("Status shared successfully!");

    } catch (error) {
      console.error("Publish status error:", error);
      showMessage("Status failed: " + error.message);

    } finally {
      publishButton.disabled = false;
    }
  });
}

// LOAD STATUSES
function loadStatuses(user) {
  if (statusListener) {
    statusListener();
    statusListener = null;
  }

  // Small time buffer to avoid client/server clock differences.
  const safeTime = new Date(
    Date.now() + 5 * 60 * 1000
  );

  const activeStatuses = query(
    collection(db, "statuses"),
    where("expiresAt", ">", safeTime)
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
        console.error("Status render error:", error);
        showMessage("Status loading failed: " + error.message);
      }
    },

    error => {
      console.error("Status listener error:", error);
      showMessage("Status loading failed: " + error.message);
    }
  );
}

// RENDER STATUSES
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

  if (!mine.length) {
    myList.textContent = "You have no active status.";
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
    time.textContent = "Expires within 24 hours";

    const remove = document.createElement("button");
    remove.className = "status-delete-btn";
    remove.textContent = "Delete";

    remove.addEventListener("click", async () => {
      if (!confirm("Delete this status?")) return;

      try {
        await deleteDoc(doc(db, "statuses", item.id));
        showMessage("Status deleted.");

      } catch (error) {
        console.error("Delete status error:", error);
        showMessage("Delete failed: " + error.message);
      }
    });

    card.append(title, message, time, remove);
    myList.appendChild(card);
  });

  if (!friends.length) {
    friendList.textContent =
      "No friends have shared updates yet.";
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

// AUTH STATUS LISTENER
onAuthStateChanged(auth, user => {
  if (user && user.emailVerified) {
    loadStatuses(user);

  } else {
    if (statusListener) {
      statusListener();
      statusListener = null;
    }

    currentStatuses = [];
    userNames = {};

    if ($("myStatusList")) {
      $("myStatusList").innerHTML = "";
    }

    if ($("friendStatusList")) {
      $("friendStatusList").innerHTML = "";
    }
  }
});
