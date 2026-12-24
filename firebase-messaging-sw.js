/* QuiPlus: recebe as notificações push (Firebase Cloud Messaging) com o site fechado */
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');
firebase.initializeApp({ apiKey: "AIzaSyBz06Yg_QkZIdRSiJomJ9nAX2KYSM4Bk3A", authDomain: "sertaoplus.firebaseapp.com", projectId: "sertaoplus", storageBucket: "sertaoplus.firebasestorage.app", messagingSenderId: "968593324721", appId: "1:968593324721:web:55682e27ce081846e20090" });
firebase.messaging();
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
