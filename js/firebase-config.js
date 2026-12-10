import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyC0cQTffoY8tubvgE6hMGrQ5cthGVBXV3g",
  authDomain: "taha-math-platform.firebaseapp.com",
  projectId: "taha-math-platform",
  storageBucket: "taha-math-platform.firebasestorage.app",
  messagingSenderId: "809166570244",
  appId: "1:809166570244:web:a7fada735df06cca5d4651",
  measurementId: "G-7RLMRTX9B9"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
