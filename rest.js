// Akses data publik yang ringan (tanpa SDK Firebase) — Random Workshop · Copyright © SRISP 2026
// Dipakai halaman konsumen (cek status & kuitansi). Membaca Firestore lewat REST API biasa.
import { firebaseConfig } from './firebase-config.js';
export const isDemo = !firebaseConfig?.apiKey || /GANTI/i.test(firebaseConfig.apiKey);
const REST = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`;
const dec = (v) => {
  if (!v || 'nullValue' in v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return decFields(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  return null;
};
const decFields = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, dec(v)]));
let demoDb = null;
export async function getDoc(col, id) {
  if (isDemo) {
    if (!demoDb) { demoDb = (await import('./db.js')).db; await demoDb.init(); }
    return demoDb.get(col, id);
  }
  const r = await fetch(`${REST}/${col}/${encodeURIComponent(id)}?key=${firebaseConfig.apiKey}`, { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(r.status === 403 ? 'Akses ditolak. Hubungi bengkel.' : 'Gagal memuat data (' + r.status + ')');
  return { id, ...decFields((await r.json()).fields) };
}
// "Realtime" ringan: cek ulang berkala hanya saat halaman terlihat
export function watchDoc(col, id, cb, onErr) {
  let stopped = false, timer = 0, sig = '';
  const run = async () => {
    clearTimeout(timer);
    if (stopped) return;
    if (!document.hidden) {
      try { const d = await getDoc(col, id); const s = JSON.stringify(d); if (s !== sig) { sig = s; cb(d); } }
      catch (e) { if (!sig) onErr?.(e); }
    }
    timer = setTimeout(run, isDemo ? 3000 : 15000);
  };
  const vis = () => { if (!document.hidden) run(); };
  document.addEventListener('visibilitychange', vis);
  run();
  return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', vis); };
}

