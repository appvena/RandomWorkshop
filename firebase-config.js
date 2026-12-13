// =============================================================
//  KONFIGURASI FIREBASE — Random Workshop
//  Project: randomworkshop-7a042 · Domain: randomworkshop.web.id
//  Copyright © SRISP 2026
//  Nilai config Web Firebase bukan rahasia; keamanan data dijaga
//  oleh Firestore Rules (file firestore.rules).
// =============================================================
export const firebaseConfig = {
  apiKey: "AIzaSyBJKPA8KWF0zAYHvaj4N2Be_Na2E7c9xk8",
  authDomain: "randomworkshop-7a042.firebaseapp.com",
  projectId: "randomworkshop-7a042",
  storageBucket: "randomworkshop-7a042.firebasestorage.app",
  messagingSenderId: "1025236709293",
  appId: "1:1025236709293:web:41535db282db441a65bb24"
};

// Email akun Management / pemilik (login lewat tombol "Management" di pojok kanan atas,
// cukup dengan kata sandi).
// WAJIB DIGANTI dengan email pemilik bengkel, dan HARUS SAMA dengan email di fungsi
// isSuper() pada file firestore.rules. Buat juga akun dengan email ini di
// Firebase Console › Authentication › Users › Add user.
export const SUPERADMIN_EMAIL = "GANTI-EMAIL-MANAGEMENT@gmail.com";

// ---- Opsional (lihat README) ----
// Kunci situs reCAPTCHA v3 untuk Firebase App Check (anti-spam). Kosongkan untuk menonaktifkan.
export const RECAPTCHA_SITE_KEY = "";
// Web Push certificate (VAPID key) dari Firebase Console › Project settings › Cloud Messaging.
// Diperlukan untuk notifikasi booking saat aplikasi tertutup. Kosongkan untuk menonaktifkan.
export const VAPID_KEY = "";
