// Cek Status Servis untuk konsumen — Random Workshop · Copyright © SRISP 2026
//
// Cara kerja (aman tanpa server tambahan):
//  - Data work order (koleksi "orders") tetap tertutup untuk publik.
//  - Setiap kali work order dibuat/diubah/dihapus oleh staf, aplikasi menyalin
//    RINGKASAN yang aman dibaca konsumen ke koleksi "tracking".
//  - ID dokumen = SHA-256 dari (No. HP + No. Polisi). Publik hanya bisa membuka
//    1 dokumen bila tahu KEDUA data tersebut (tidak bisa melihat daftar).
//  - Tidak ada harga modal, komisi, atau data internal lain yang disalin.
import { normHp, normPlate } from './util.js';

const MAX_ORDERS = 8;

export async function trackKey(hp, nopol) {
  const h = normHp(hp), p = normPlate(nopol);
  if (h.length < 10 || p.length < 3) return '';
  const data = new TextEncoder().encode(`rw1|${h}|${p}`);
  if (!crypto?.subtle) throw new Error('Browser tidak mendukung enkripsi. Buka melalui https://');
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const trackUrl = (nopol = '') =>
  new URL('index.html' + (nopol ? '?nopol=' + encodeURIComponent(nopol) : ''), location.href).href;

const disc = (o, i) => (i.uid ? Math.min(Number(o.diskonItem?.[i.uid]) || 0, (Number(i.qty) || 0) * (Number(i.harga) || 0)) : 0);

// Ringkasan 1 work order yang aman ditampilkan ke konsumen
function publicOrder(o) {
  return {
    no: o.no || '', status: o.status || 'antri',
    masukAt: o.createdAt || '', mulaiAt: o.mulaiAt || '', selesaiAt: o.selesaiAt || '', paidAt: o.paidAt || '', batalAt: o.batalAt || '',
    estimasi: o.estimasi || '', km: Number(o.km) || 0, keluhan: o.keluhan || '', mekanik: o.mechanicNama || '',
    items: (o.items || []).map((i) => ({ type: i.type, nama: i.nama, qty: Number(i.qty) || 0, jumlah: (Number(i.qty) || 0) * (Number(i.harga) || 0) - disc(o, i) })),
    diskon: Number(o.diskon) || 0, total: Number(o.total) || 0, metodeBayar: o.status === 'lunas' ? o.metodeBayar || '' : '',
    receiptId: o.status === 'lunas' ? o.receiptId || '' : '',
  };
}

// Bangun ulang dokumen tracking untuk pasangan No. HP + No. Polisi
export async function syncTracking(db, hp, nopol) {
  const key = await trackKey(hp, nopol).catch(() => '');
  if (!key) return;
  const h = normHp(hp), p = normPlate(nopol);
  const rows = (await db.find('orders', [['nopolKey', '==', p]]))
    .filter((o) => o.jenis !== 'jual' && o.status !== 'draft' && normHp(o.hp) === h)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, MAX_ORDERS);
  if (!rows.length) { await db.remove('tracking', key).catch(() => {}); return; }
  const last = rows[0];
  await db.set('tracking', key, {
    v: 1, nopol: last.nopol || '', jenisKend: last.jenisKend === 'mobil' ? 'mobil' : 'motor', kendaraan: last.kendaraan || '', noMesin: last.noMesin ? String(last.noMesin).slice(0, 3) + '•••' + String(last.noMesin).slice(-2) : '',
    nama: last.customerNama || '', orders: rows.map(publicOrder), syncedAt: new Date().toISOString(),
  });
}

// Pasang "kait" pada lapisan data: setiap perubahan work order ikut memperbarui status konsumen.
export function installTrackingHooks(db) {
  if (db._trackHooked) return;
  db._trackHooked = true;
  const queue = new Map();
  const schedule = (hp, nopol) => {
    if (!hp || !nopol) return;
    const k = normHp(hp) + '|' + normPlate(nopol);
    clearTimeout(queue.get(k));
    queue.set(k, setTimeout(() => { queue.delete(k); syncTracking(db, hp, nopol).catch((e) => console.warn('tracking', e)); }, 700));
  };
  const after = async (id, prev) => {
    try {
      const o = await db.get('orders', id);
      if (prev && (normHp(prev.hp) !== normHp(o?.hp) || normPlate(prev.nopol) !== normPlate(o?.nopol))) schedule(prev.hp, prev.nopol);
      if (o) schedule(o.hp, o.nopol);
    } catch (e) { console.warn('tracking', e); }
  };
  const { add, set, update, remove } = db;
  db.add = async (c, d) => { const id = await add.call(db, c, d); if (c === 'orders') after(id); return id; };
  db.set = async (c, id, d) => { const prev = c === 'orders' ? await db.get('orders', id).catch(() => null) : null; await set.call(db, c, id, d); if (c === 'orders') after(id, prev); };
  db.update = async (c, id, d) => {
    const prev = c === 'orders' && ('hp' in d || 'nopol' in d) ? await db.get('orders', id).catch(() => null) : null;
    await update.call(db, c, id, d);
    if (c === 'orders') after(id, prev);
  };
  db.remove = async (c, id) => {
    const prev = c === 'orders' ? await db.get('orders', id).catch(() => null) : null;
    await remove.call(db, c, id);
    if (prev) schedule(prev.hp, prev.nopol);
  };
}

// Isi awal untuk data lama (dipanggil sekali oleh Admin/Management)
export async function backfillTracking(db, sinceISO) {
  const rows = [
    ...(await db.find('orders', [['aktif', '==', true]])),
    ...(await db.find('orders', [['createdAt', '>=', sinceISO]])),
  ];
  const pairs = new Map();
  for (const o of rows) if (o.hp && o.nopol && o.jenis !== 'jual') pairs.set(normHp(o.hp) + '|' + normPlate(o.nopol), o);
  let n = 0;
  for (const o of pairs.values()) { await syncTracking(db, o.hp, o.nopol).catch(() => {}); n++; }
  return n;
}
