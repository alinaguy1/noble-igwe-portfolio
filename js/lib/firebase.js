
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyAiUuQinM_r5ErwhIOztTLa5MWKBHgJQX4',
  authDomain: 'noble-igwe-portfolio.firebaseapp.com',
  projectId: 'noble-igwe-portfolio',
  storageBucket: 'noble-igwe-portfolio.firebasestorage.app',
  messagingSenderId: '369454812516',
  appId: '1:369454812516:web:b9f3e0a37029925e53fe71',
  measurementId: 'G-RLDQYXLMFF'
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
