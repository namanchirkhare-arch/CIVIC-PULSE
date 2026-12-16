// Firebase client-side service configuration for CivicPulse Nagpur.
// IMPORTANT: This file is used by the frontend to connect to Firebase services.
// Firebase web config is not a server secret. Protect data with Firebase Security Rules.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp, query, orderBy, onSnapshot, doc, getDoc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyD_usZU9L--UAcXzzViEQIOiaQrOtlFSBE",
  authDomain: "civicpulse-nagpur.firebaseapp.com",
  projectId: "civicpulse-nagpur",
  storageBucket: "civicpulse-nagpur.firebasestorage.app",
  messagingSenderId: "208588451632",
  appId: "1:208588451632:web:852ba0eeb27e6807dda2f5"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export { collection, addDoc, serverTimestamp, query, orderBy, onSnapshot, doc, getDoc, updateDoc, deleteDoc, signInWithEmailAndPassword, signOut, onAuthStateChanged };
