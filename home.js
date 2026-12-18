// Halaman depan konsumen: Cek Status Servis — Random Workshop · Copyright © SRISP 2026
// Dibuat seringan mungkin untuk HP: TIDAK memuat SDK Firebase (±300 KB). Data dibaca langsung
// lewat Firestore REST API (fetch biasa) dan diperbarui otomatis setiap 15 detik selama halaman terbuka.
import { getDoc, watchDoc } from './rest.js';
import { setupLedClock } from './ledclock.js';
import { esc, rp, num, fmtDT, fmtDate, plateCanon, normHp, normPlate, waLink, timeAgo } from './util.js';
import { trackKey } from './tracking.js';
import { VERSION } from './version.js';
import { setupTheme } from './theme.js';
import { setupPWA } from './pwa.js';

document.querySelectorAll('[data-ver]').forEach((el) => (el.textContent = 'v' + VERSION));
setupTheme();
setupPWA();
setupLedClock();

const $ = (s, el = document) => el.querySelector(s);
const f = $('#cf'), res = $('#res');
const MEM = 'rw_track';
let st = { nama: 'Random Workshop' };
let stop = null;

const STEPS = [
  ['antri', 'Diterima', 'Kendaraan masuk antrean'],
  ['dikerjakan', 'Dikerjakan', 'Mekanik sedang menangani'],
  ['selesai', 'Selesai', 'Siap diambil'],
  ['lunas', 'Diambil', 'Pembayaran lunas'],
];
const LABEL = { antri: 'Dalam Antrean', dikerjakan: 'Sedang Dikerjakan', selesai: 'Selesai · Siap Diambil', lunas: 'Selesai & Lunas', batal: 'Dibatalkan' };
const CLS = { antri: 's-antri', dikerjakan: 's-kerja', selesai: 's-selesai', lunas: 's-lunas', batal: 's-batal' };
const chip = (s) => `<span class="chip ${CLS[s] || ''}">${esc(LABEL[s] || s)}</span>`;

// ---- isi awal: dari link WA (?nopol=) atau data yang diingat ----
(() => {
  const q = new URLSearchParams(location.search);
  let mem = null;
  try { mem = JSON.parse(localStorage.getItem(MEM)); } catch {}
  if (mem?.hp) f.hp.value = mem.hp;
  if (mem?.nopol) f.nopol.value = mem.nopol;
  if (q.get('nopol')) f.nopol.value = plateCanon(q.get('nopol'));
  if (mem?.hp && mem?.nopol && (!q.get('nopol') || normPlate(q.get('nopol')) === normPlate(mem.nopol))) setTimeout(() => f.requestSubmit(), 0);
  else if (q.get('nopol')) f.hp.focus();
})();

(async () => {
  try { const s = await getDoc('settings', 'bengkel'); if (s) st = s; } catch {}
  $('#info').innerHTML = [
    st.alamat && `<span>📍 ${esc(st.alamat)}</span>`,
    st.jamBuka && `<span>🕗 ${esc(st.jamBuka)}</span>`,
    st.hp && `<a href="${waLink(st.hp)}" target="_blank" rel="noopener">💬 ${esc(st.hp)}</a>`,
  ].filter(Boolean).join('');
})();

f.nopol.addEventListener('blur', () => { if (f.nopol.value.trim()) f.nopol.value = plateCanon(f.nopol.value); });

f.addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#err').innerHTML = '';
  const hp = f.hp.value.trim(), nopol = plateCanon(f.nopol.value);
  if (normHp(hp).length < 10) { $('#err').innerHTML = '<div class="hint err">No. HP tidak valid. Contoh: 081234567890</div>'; f.hp.focus(); return; }
  if (normPlate(nopol).length < 3) { $('#err').innerHTML = '<div class="hint err">No. Polisi tidak valid. Contoh: B 1234 XYZ</div>'; f.nopol.focus(); return; }
  f.nopol.value = nopol;
  if (!f.ingat.checked) try { localStorage.removeItem(MEM); } catch {}
  const btn = f.querySelector('[type=submit]');
  btn.disabled = true;
  res.classList.remove('hidden');
  res.innerHTML = '<div class="card loading"><div class="spinner"></div></div>';
  try {
    const key = await trackKey(hp, nopol);
    stop?.();
    let first = true;
    stop = watchDoc('tracking', key, (doc) => {
      render(doc, hp, nopol);
      if (first) { first = false; btn.disabled = false; res.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }, (err) => {
      btn.disabled = false;
      res.innerHTML = `<div class="card"><div class="hint err">Gagal memuat data. Periksa koneksi internet lalu coba lagi.</div></div>`;
      console.error(err);
    });
  } catch (err) {
    btn.disabled = false;
    res.innerHTML = `<div class="card"><div class="hint err">${esc(err.message || 'Gagal memuat data.')}</div></div>`;
  }
});

function waBengkel(text) {
  return st.hp ? `<a class="btn wa lg" href="${waLink(st.hp, text)}" target="_blank" rel="noopener">Hubungi Bengkel via WhatsApp</a>` : '';
}

function render(d, hp, nopol) {
  if (d && f.ingat.checked) try { localStorage.setItem(MEM, JSON.stringify({ hp, nopol })); } catch {}
  if (!d) {
    res.innerHTML = `<div class="card trk-none">
      <div class="done-check bad">?</div>
      <h2>Data tidak ditemukan</h2>
      <p>Tidak ada data servis untuk <b>${esc(nopol)}</b> dengan No. HP <b>${esc(hp)}</b>.</p>
      <ul class="trk-tips">
        <li>Pastikan No. HP sama dengan yang Anda berikan saat menyerahkan kendaraan.</li>
        <li>Periksa kembali penulisan No. Polisi.</li>
        <li>Data baru tampil setelah kendaraan Anda didaftarkan oleh petugas bengkel.</li>
      </ul>
      <div class="trk-actions">${waBengkel(`Halo ${st.nama}, saya ingin menanyakan status servis kendaraan ${nopol}.`)}<a class="btn lg" href="booking.html">Booking Servis</a></div>
    </div>`;
    return;
  }
  const orders = d.orders || [];
  const cur = orders.find((o) => ['antri', 'dikerjakan', 'selesai'].includes(o.status)) || orders[0];
  const hist = orders.filter((o) => o !== cur && o.status === 'lunas');
  res.innerHTML = `
    <section class="card trk-veh">
      <div class="trk-plate">${esc(d.nopol)}</div>
      <div class="trk-veh-info"><b>${d.jenisKend === 'mobil' ? '🚗' : '🏍️'} ${esc(d.kendaraan || 'Kendaraan')}</b><span>Pemilik: ${esc(d.nama || '-')}${d.noMesin ? ` · No. mesin ${esc(d.noMesin)}` : ''}</span></div>
      <div class="trk-live" title="Halaman ini diperbarui otomatis"><i></i>Live</div>
    </section>
    ${cur ? current(cur) : ''}
    ${hist.length ? `<section class="card"><h2>Riwayat Servis</h2><div class="trk-hist">${hist.map(histRow).join('')}</div></section>` : ''}
    <div class="trk-actions">
      ${waBengkel(`Halo ${st.nama}, saya ingin menanyakan servis kendaraan ${d.nopol}${cur ? ` (No. ${cur.no})` : ''}.`)}
      <a class="btn lg" href="booking.html">Booking Servis Berikutnya</a>
      <button type="button" class="btn ghost lg" id="other">Cek kendaraan lain</button>
    </div>
    <p class="muted small center">Data diperbarui ${esc(timeAgo(d.syncedAt || d.updatedAt))} · halaman ini memperbarui status secara otomatis.</p>`;
  $('#other').onclick = () => { stop?.(); stop = null; res.classList.add('hidden'); f.reset(); try { localStorage.removeItem(MEM); } catch {} f.hp.focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
}

function current(o) {
  const idx = o.status === 'batal' ? -1 : STEPS.findIndex((s) => s[0] === o.status);
  const times = { antri: o.masukAt, dikerjakan: o.mulaiAt, selesai: o.selesaiAt, lunas: o.paidAt };
  const msg = {
    antri: 'Kendaraan Anda sudah kami terima dan sedang menunggu giliran pengerjaan.',
    dikerjakan: `Kendaraan Anda sedang dikerjakan${o.mekanik ? ` oleh mekanik <b>${esc(o.mekanik)}</b>` : ''}.`,
    selesai: `Servis sudah <b>selesai</b>. Kendaraan siap diambil${st.jamBuka ? ` pada jam buka (${esc(st.jamBuka)})` : ''}.`,
    lunas: 'Servis selesai dan pembayaran sudah lunas. Terima kasih atas kepercayaan Anda!',
    batal: 'Work order ini dibatalkan. Hubungi bengkel untuk informasi lebih lanjut.',
  }[o.status] || '';
  const jasa = (o.items || []).filter((i) => i.type === 'jasa'), part = (o.items || []).filter((i) => i.type !== 'jasa');
  const list = (arr) => arr.map((i) => `<li><span>${esc(i.nama)}${i.qty > 1 ? ` <small>× ${num(i.qty)}</small>` : ''}</span><b>${rp(i.jumlah)}</b></li>`).join('');
  const lunas = o.status === 'lunas';
  return `<section class="card trk-cur st-${esc(o.status)}">
    <div class="trk-cur-head"><div><small>Work order</small><b>${esc(o.no)}</b></div>${chip(o.status)}</div>
    <ol class="trk-steps ${o.status === 'batal' ? 'off' : ''}">
      ${STEPS.map(([k, lbl, sub], i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}"><i>${i < idx || (i === idx && i === 3) ? '✓' : i + 1}</i><b>${lbl}</b><span>${times[k] && i <= idx ? esc(fmtDT(times[k])) : esc(sub)}</span></li>`).join('')}
    </ol>
    <p class="trk-msg">${msg}</p>
    <dl class="trk-info">
      <dt>Masuk</dt><dd>${esc(fmtDT(o.masukAt))}</dd>
      ${o.estimasi && !['selesai', 'lunas', 'batal'].includes(o.status) ? `<dt>Estimasi selesai</dt><dd><b>${esc(fmtDT(o.estimasi))}</b></dd>` : ''}
      ${o.km ? `<dt>Kilometer</dt><dd>${num(o.km)} km</dd>` : ''}
      ${o.mekanik ? `<dt>Mekanik</dt><dd>${esc(o.mekanik)}</dd>` : ''}
      <dt>Keluhan</dt><dd>${esc(o.keluhan || '-')}</dd>
    </dl>
    ${(o.items || []).length ? `<div class="trk-items">
      ${jasa.length ? `<h3>Jasa servis</h3><ul>${list(jasa)}</ul>` : ''}
      ${part.length ? `<h3>Sparepart</h3><ul>${list(part)}</ul>` : ''}
      ${o.diskon ? `<ul><li class="disc"><span>Diskon</span><b>− ${rp(o.diskon)}</b></li></ul>` : ''}
      <div class="trk-total"><span>${lunas ? 'Total dibayar' : o.status === 'selesai' ? 'Total tagihan' : 'Estimasi biaya sementara'}</span><b>${rp(o.total)}</b></div>
      ${!lunas && o.status !== 'selesai' ? '<p class="muted small">Rincian dapat bertambah sesuai hasil pemeriksaan mekanik.</p>' : ''}
    </div>` : '<p class="muted small">Rincian pekerjaan akan tampil setelah mekanik melakukan pemeriksaan.</p>'}
    ${lunas && o.receiptId ? `<a class="btn primary block" href="kuitansi.html?k=${encodeURIComponent(o.receiptId)}">Lihat Kuitansi Resmi</a>` : ''}
  </section>`;
}

function histRow(o) {
  return `<div class="trk-h">
    <div><b>${esc(fmtDate(o.paidAt || o.masukAt))}</b><span>${esc(o.no)}${o.km ? ` · ${num(o.km)} km` : ''}</span>
      <small>${esc((o.items || []).filter((i) => i.type === 'jasa').map((i) => i.nama).join(', ') || o.keluhan || '-')}</small></div>
    <div class="trk-h-r"><b>${rp(o.total)}</b>${o.receiptId ? `<a href="kuitansi.html?k=${encodeURIComponent(o.receiptId)}">Kuitansi →</a>` : ''}</div>
  </div>`;
}
