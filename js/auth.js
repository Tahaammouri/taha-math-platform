import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";

export const ADMIN_EMAIL = "tahaammouri131@gmail.com";

export function watchAuth(callback) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      callback(null, null);
      return;
    }

    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      callback(user, { id: snap.id, ...snap.data() });
    } else {
      if ((user.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
        const adminProfile = {
          name: "الأستاذ طه",
          email: user.email,
          role: "admin",
          gradeId: "",
          approved: true,
          createdAt: serverTimestamp()
        };
        await setDoc(userRef, adminProfile);
        callback(user, { id: user.uid, ...adminProfile });
      } else {
        callback(user, null);
      }
    }
  });
}

export async function loginUser(email, password) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerStudent(name, email, password, gradeId) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const profile = {
    name: name.trim(),
    email: email.trim(),
    role: "student",
    gradeId,
    approved: false,
    createdAt: serverTimestamp()
  };
  await setDoc(doc(db, "users", cred.user.uid), profile);
  return cred.user;
}

export async function logoutUser() {
  return signOut(auth);
}
