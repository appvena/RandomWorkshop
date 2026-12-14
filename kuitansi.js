// Halaman kuitansi publik (verifikasi) — Random Workshop · Copyright © SRISP 2026
import { getDoc } from './rest.js';
import { esc, waLink } from './util.js';
import { loadQR, receiptPDF, receiptFileName, receiptHTML } from './receipt.js';
import { VERSION } from './version.js';
document.querySelectorAll('[data-ver]').forEach((el) => (el.textContent = 'v' + VERSION));
import { setupTheme } from './theme.js';
import { setupPWA } from './pwa.js';
setupTheme();
setupPWA();

const box = document.getElementById('kw');
const id = new URLSearchParams(location.search).get('k') || '';

(async () => {
  let r = null;
  try { if (id) r = await getDoc('receipts', id); } catch (e) { console.error(e); }
  if (!r) {
    box.innerHTML = `<div class="card kw-invalid"><div class="done-check bad">!</div><h2>Kuitansi tidak ditemukan</h2>
      <p class="muted">Tautan tidak valid atau kuitansi telah dibatalkan. Hubungi bengkel untuk informasi lebih lanjut.</p></div>`;
    return;
  }
  await loadQR();
  const b = r.bengkel || {};
  document.title = `Kuitansi ${r.receiptNo} · ${b.nama || 'Random Workshop'}`;
  box.innerHTML = `
    <div class="kw-verified">✓ Kuitansi asli — diterbitkan oleh <b>${esc(b.nama)}</b> dan tercatat di sistem bengkel</div>
    <div class="rk-screen"><div class="rk-scale">${receiptHTML(r, location.href)}</div></div>
    <div class="kw-actions">
      <button class="btn primary lg" id="dl">Unduh PDF</button>
      <button class="btn lg" id="sh" hidden>Bagikan</button>
      <a class="btn lg" href="index.html${r.nopol ? '?nopol=' + encodeURIComponent(r.nopol) : ''}">Status Servis</a>
      ${b.hp ? `<a class="btn wa lg" href="${waLink(b.hp, `Halo ${b.nama}, saya ${r.customerNama} (kuitansi ${r.receiptNo}).`)}" target="_blank" rel="noopener">Hubungi Bengkel</a>` : ''}
    </div>`;
  fit();
  addEventListener('resize', fit);
  addEventListener('load', fit);
  document.fonts?.ready.then(fit);
  box.querySelectorAll('img').forEach((im) => im.addEventListener('load', fit));
  let blob = null;
  const getBlob = async () => (blob ||= await receiptPDF(r, location.href));
  document.getElementById('dl').onclick = async (e) => {
    const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Menyiapkan PDF…';
    try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await getBlob()); a.download = receiptFileName(r);
    document.body.appendChild(a); a.click(); a.remove();
    } finally { btn.disabled = false; btn.textContent = 'Unduh PDF'; }
  };
  const sh = document.getElementById('sh');
  if (navigator.canShare) {
    sh.hidden = false;
    sh.onclick = async () => {
      const file = new File([await getBlob()], receiptFileName(r), { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: 'Kuitansi ' + r.receiptNo }).catch(() => {});
      else navigator.share({ url: location.href, title: 'Kuitansi ' + r.receiptNo }).catch(() => {});
    };
  }
})();

// Kuitansi ditampilkan seukuran kertas (210 mm) lalu diperkecil agar pas di layar HP
function fit() {
  const wrap = document.querySelector('.rk-screen'), sc = document.querySelector('.rk-scale');
  if (!wrap || !sc) return;
  sc.style.transform = '';
  const k = Math.min(1, wrap.clientWidth / sc.offsetWidth);
  sc.style.transform = `scale(${k})`;
  wrap.style.height = sc.offsetHeight * k + 'px';
}
