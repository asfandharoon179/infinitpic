import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

// ── Firebase config ────────────────────────────────────────────────────────
// Replace these values with your own Firebase project credentials
// https://console.firebase.google.com → Project Settings → Your apps → Firebase SDK snippet
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain:        "infinitpic.firebaseapp.com",
  projectId:         "infinitpic",
  storageBucket:     "infinitpic.firebasestorage.app",
  messagingSenderId: "702526900981",
  appId:             "1:702526900981:web:13678c902695e121f993bc",
  measurementId:     "G-KQTVTVXBDH"
};

const app  = initializeApp(firebaseConfig);
const auth = getAuth(app);

export { app, auth };
