
import {
  auth,
  db,
  collection,
  doc,
  getDocs,
  setDoc,
  query,
  where,
  serverTimestamp
} from "./firebase.js";

const app = document.getElementById("app");
const communityList = document.getElementById("communityList");

if (app && communityList) {
  const groupButton = document.createElement("button");
  groupButton.textContent = "＋ Create Group";
  groupButton.id = "createGroupBtn";

  communityList.before(groupButton);

  groupButton.onclick = createGroup;
}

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

      if (friend.uid === user.uid) continue;

      if (!participants.includes(friend.uid)) {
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
