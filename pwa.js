// PWA: service worker + tombol install — Random Workshop · Copyright © SRISP 2026
let deferred = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone();
const btns = () => document.querySelectorAll('[data-install]');
const show = (v) => btns().forEach((b) => (b.hidden = !v));

export const canInstall = () => !standalone() && (!!deferred || isIOS());

// Layar penuh otomatis di browser HP & PC.
// Browser hanya mengizinkan layar penuh setelah ada sentuhan/klik/ketikan pertama, jadi
// layar penuh aktif pada interaksi pertama. Bila pengguna keluar sendiri (Esc / tombol kembali),
// tidak dipaksa lagi selama sesi itu. Aplikasi yang di-install (PWA) sudah layar penuh lewat manifest.
function setupFullscreen() {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  if (!req || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) return;
  let off = false;
  try { off = sessionStorage.getItem('rw_fs_off') === '1'; } catch {}
  if (off) return;
  let mine = false;
  const go = (e) => {
    if (fsEl() || off) return;
    if (e.type === 'keydown' && (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Escape' || e.key === 'F11')) return;
    if (e.target?.closest?.('a[target=_blank], a[download], [data-no-fs]')) return;
    try {
      const r = req.call(el, { navigationUI: 'hide' });
      mine = true;
      r?.catch?.(() => { mine = false; });
    } catch {}
  };
  ['pointerup', 'keydown'].forEach((t) => document.addEventListener(t, go, { capture: true, passive: true }));
  const chg = () => {
    if (fsEl()) return;
    if (mine) { off = true; try { sessionStorage.setItem('rw_fs_off', '1'); } catch {} }
  };
  document.addEventListener('fullscreenchange', chg);
  document.addEventListener('webkitfullscreenchange', chg);
}

export function setupPWA() {
  setupFullscreen();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; show(true); });
  window.addEventListener('appinstalled', () => { deferred = null; show(false); });
  if (isIOS()) show(true);
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-install]');
    if (!b) return;
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice.catch(() => {});
      deferred = null;
      show(false);
    } else if (isIOS()) {
      alert('Untuk memasang di iPhone/iPad:\n1. Ketuk tombol Bagikan (kotak dengan panah ke atas)\n2. Pilih "Tambah ke Layar Utama"');
    } else {
      alert('Buka menu browser (⋮) lalu pilih "Instal aplikasi" / "Tambahkan ke layar utama".');
    }
  });
}
