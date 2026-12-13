// Kuitansi digital (PDF + QR + barcode) — Random Workshop · Copyright © SRISP 2026
import { rp, num, fmtDT, fmtLong, esc } from './util.js';

/* ---------- pemuat library (lazy, hanya saat dibutuhkan) ---------- */
const loaded = {};
function loadScript(src) {
  return (loaded[src] ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = res;
    s.onerror = () => { delete loaded[src]; rej(new Error('Gagal memuat ' + src + '. Periksa koneksi.')); };
    document.head.appendChild(s);
  }));
}
export const loadLibs = () => Promise.all([loadScript('lib-jspdf.js'), loadScript('lib-qrcode.js'), loadScript('lib-barcode.js')]);

export const showName = (n) => (/^super ?admin$/i.test(String(n || '').trim()) ? 'Management' : n);
export const receiptUrl = (id) => new URL('kuitansi.html?k=' + encodeURIComponent(id), location.href).href;

export function genToken(n = 22) {
  const c = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint8Array(n))].map((x) => c[x % c.length]).join('');
}

/* ---------- terbilang (Bahasa Indonesia) ---------- */
export function terbilang(n) {
  n = Math.floor(Math.abs(Number(n) || 0));
  const s = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  const f = (x) =>
    x < 12 ? s[x]
      : x < 20 ? f(x - 10) + ' belas'
      : x < 100 ? f(Math.floor(x / 10)) + ' puluh ' + f(x % 10)
      : x < 200 ? 'seratus ' + f(x - 100)
      : x < 1000 ? f(Math.floor(x / 100)) + ' ratus ' + f(x % 100)
      : x < 2000 ? 'seribu ' + f(x - 1000)
      : x < 1e6 ? f(Math.floor(x / 1000)) + ' ribu ' + f(x % 1000)
      : x < 1e9 ? f(Math.floor(x / 1e6)) + ' juta ' + f(x % 1e6)
      : x < 1e12 ? f(Math.floor(x / 1e9)) + ' miliar ' + f(x % 1e9)
      : f(Math.floor(x / 1e12)) + ' triliun ' + f(x % 1e12);
  const r = (f(n).replace(/\s+/g, ' ').trim() || 'nol') + ' rupiah';
  return r.replace(/\b\w/g, (c) => c.toUpperCase());
}

/* ---------- snapshot data kuitansi (disimpan di koleksi receipts) ---------- */
export function buildReceipt(o, st, kasir) {
  const disc = (i) => (i.uid ? Math.min(Number(o.diskonItem?.[i.uid]) || 0, (Number(i.qty) || 0) * (Number(i.harga) || 0)) : 0);
  const items = (o.items || []).map((i) => ({ type: i.type, nama: i.nama, qty: Number(i.qty) || 0, harga: Number(i.harga) || 0, diskon: disc(i) }));
  const subtotal = items.reduce((s, i) => s + i.qty * i.harga, 0);
  const diskonItem = items.reduce((s, i) => s + i.diskon, 0);
  return {
    receiptNo: 'KW' + String(o.no || '').replace(/^WO/, ''),
    orderNo: o.no, orderId: o.id || '',
    tanggal: o.paidAt || new Date().toISOString(),
    customerNama: o.customerNama || '', nopol: o.nopol || '', kendaraan: o.kendaraan || '', km: Number(o.km) || 0, noMesin: o.noMesin || '',
    mechanicNama: o.mechanicNama || '', keluhan: o.keluhan || '', catatan: o.catatan || '',
    jenis: o.jenis || 'servis', items, subtotal, diskonItem, diskon: Number(o.diskon) || 0, total: Number(o.total) || 0,
    metodeBayar: o.metodeBayar || '', dibayar: Number(o.dibayar) || 0, kembali: Number(o.kembali) || 0,
    kasir: showName(o.kasir || kasir || ''),
    bengkel: { nama: st.nama || '', alamat: st.alamat || '', hp: st.hp || '', kota: st.kota || '', catatanNota: st.catatanNota || '' },
  };
}

/* ---------- QR & barcode untuk halaman web ---------- */
export function qrSvg(text, px = 132) {
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
export function barcodeSvg(text) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  window.JsBarcode(svg, text, { format: 'CODE128', displayValue: true, fontSize: 14, height: 52, width: 1.6, margin: 6, background: '#ffffff', lineColor: '#000000', font: 'monospace' });
  return svg.outerHTML;
}

/* =============================================================
   KUITANSI RESMI — dipakai bersama oleh PDF, cetak ½ A4 & halaman online
   ============================================================= */
export const BRAND_TAG = 'Bengkel & Servis Sepeda Motor';
const fmtTgl = (iso) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-');
const fmtJam = (iso) => (iso ? new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '');
const hostOf = (url) => { try { return new URL(url).host; } catch { return ''; } };
export const forText = (r) => (r.jenis === 'jual'
  ? `Pembelian sparepart sesuai rincian di bawah ini, No. Transaksi ${r.orderNo}`
  : `Jasa servis & sparepart sepeda motor ${r.nopol} (${r.kendaraan || '-'}), Work Order No. ${r.orderNo}`);
const vehInfo = (r) => (r.jenis === 'jual'
  ? [['Jenis', 'Penjualan sparepart'], ['Jumlah item', String((r.items || []).length)], ['Metode bayar', r.metodeBayar || '-']]
  : [['No. Polisi', r.nopol || '-'], ['Kendaraan', r.kendaraan || '-'], ['No. Mesin', r.noMesin || '-'], ['Kilometer', r.km ? num(r.km) + ' km' : '-'], ['Mekanik', r.mechanicNama || '-']]);
const amt = (n) => rp(n) + ',-';

// Cap LUNAS bulat (SVG) — teks melingkar nama bengkel & tanggal
export function stampSvg(nama, iso, size = 92) {
  const top = String(nama || '').toUpperCase().slice(0, 26), bot = '★ ' + (iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '') + ' ★';
  return `<svg class="rk-stamp" viewBox="0 0 100 100" width="${size}" height="${size}" aria-label="Cap LUNAS">
    <defs><path id="rkTop" d="M 16 50 A 34 34 0 0 1 84 50"/><path id="rkBot" d="M 14 50 A 36 36 0 0 0 86 50"/></defs>
    <g fill="none" stroke="currentColor"><circle cx="50" cy="50" r="47" stroke-width="2.6"/><circle cx="50" cy="50" r="42.5" stroke-width=".9"/><circle cx="50" cy="50" r="26" stroke-width=".9"/></g>
    <g fill="currentColor" font-family="Arial, Helvetica, sans-serif" font-weight="700">
      <text font-size="8.2" letter-spacing=".6"><textPath href="#rkTop" startOffset="50%" text-anchor="middle">${esc(top)}</textPath></text>
      <text font-size="6.6" letter-spacing=".4"><textPath href="#rkBot" startOffset="50%" text-anchor="middle">${esc(bot)}</textPath></text>
      <rect x="9" y="41" width="82" height="18" fill="#fff" stroke="currentColor" stroke-width="1.4"/>
      <text x="50" y="55.2" font-size="14.5" font-weight="900" text-anchor="middle" letter-spacing="2.2">LUNAS</text>
    </g></svg>`;
}

/* ---------- versi HTML (cetak ½ A4 & halaman online) ---------- */
export function receiptHTML(r, url, opts = {}) {
  const b = r.bengkel || {};
  const kasir = showName(r.kasir) || '';
  const host = hostOf(url);
  let qr = '';
  try { qr = qrSvg(url, 80); } catch {}
  const rows = (r.items || []).map((i, n) => `<tr><td class="c">${n + 1}</td><td>${esc(i.nama)}</td><td class="c">${num(i.qty)}</td><td class="n">${num(i.harga)}</td><td class="n">${i.diskon ? '(' + num(i.diskon) + ')' : '–'}</td><td class="n"><b>${num(i.qty * i.harga - (i.diskon || 0))}</b></td></tr>`).join('')
    || '<tr><td class="c">–</td><td colspan="5">Tidak ada rincian</td></tr>';
  const disc = (r.diskonItem || 0) + (r.diskon || 0);
  const notes = [r.catatan && 'Catatan: ' + r.catatan, b.catatanNota].filter(Boolean);
  return `<div class="rk${opts.auto ? ' auto' : ''}">
  <div class="rk-wm" aria-hidden="true"><img src="logo-badge.png" alt=""></div>
  <header class="rk-kop">
    <img class="rk-badge" src="logo-badge.png" alt="">
    <div class="rk-id"><b>${esc(String(b.nama || 'Random Workshop').toUpperCase())}</b><i>${BRAND_TAG}</i>
      ${b.alamat ? `<span>${esc(b.alamat)}</span>` : ''}<span>${[b.hp && 'Telp/WA ' + esc(b.hp), host && esc(host)].filter(Boolean).join(' &nbsp;·&nbsp; ')}</span></div>
    <div class="rk-box"><div class="rk-box-t">KUITANSI</div>
      <table><tr><td>No.</td><td><b>${esc(r.receiptNo)}</b></td></tr><tr><td>Tanggal</td><td>${esc(fmtTgl(r.tanggal))}, ${esc(fmtJam(r.tanggal))}</td></tr></table>
      ${opts.label ? `<em>${esc(opts.label)}</em>` : ''}</div>
  </header>
  <div class="rk-rule"><i></i></div>
  <table class="rk-fields">
    <tr><th>Sudah terima dari</th><td>:</td><td class="rk-dot"><b>${esc(r.customerNama || 'Umum')}</b></td></tr>
    <tr><th>Banyaknya uang</th><td>:</td><td><div class="rk-band"># ${esc(terbilang(r.total))} #</div></td></tr>
    <tr><th>Untuk pembayaran</th><td>:</td><td class="rk-dot">${esc(forText(r))}</td></tr>
    <tr class="rk-sub"><th></th><td></td><td>${vehInfo(r).filter(([k]) => !['No. Polisi', 'Kendaraan', 'Metode bayar'].includes(k)).map(([k, v]) => `<span>${k}: <b>${esc(v)}</b></span>`).join('')}</td></tr>
  </table>
  <table class="rk-items">
    <thead><tr><th class="c">No</th><th>Uraian</th><th class="c">Qty</th><th class="n">Harga Satuan</th><th class="n">Diskon</th><th class="n">Jumlah (Rp)</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot>
      ${disc ? `<tr><td colspan="5">Subtotal</td><td class="n">${num(r.subtotal)}</td></tr>` : ''}
      ${r.diskonItem ? `<tr><td colspan="5">Diskon item</td><td class="n">(${num(r.diskonItem)})</td></tr>` : ''}
      ${r.diskon ? `<tr><td colspan="5">Diskon nota</td><td class="n">(${num(r.diskon)})</td></tr>` : ''}
      <tr class="grand"><td colspan="5">TOTAL</td><td class="n">${num(r.total)}</td></tr>
    </tfoot>
  </table>
  <div class="rk-bottom">
    <div class="rk-amt"><small>Jumlah dibayar</small><div class="rk-amt-box">${esc(amt(r.total))}</div>
      <p>Pembayaran: <b>${esc(r.metodeBayar || '-')}</b> · Diterima ${esc(rp(r.dibayar))} · Kembali ${esc(rp(r.kembali))}</p>
      ${notes.length ? `<p class="rk-note">${notes.map(esc).join('<br>')}</p>` : ''}</div>
    <div class="rk-ver">${qr ? `<div class="rk-qr">${qr}</div>` : ''}<p><b>Verifikasi keaslian</b>Pindai kode QR untuk membuka kuitansi asli dari sistem bengkel.<code>${esc(r.receiptNo)}</code></p></div>
    <div class="rk-sign"><span>${esc([b.kota, fmtTgl(r.tanggal)].filter(Boolean).join(', '))}</span><span>Penerima,</span>
      <div class="rk-sign-sp">${stampSvg(b.nama, r.tanggal)}</div><b>${esc(kasir || '....................')}</b><small>Kasir ${esc(b.nama || '')}</small></div>
  </div>
  <footer class="rk-foot"><span>Kuitansi ini diterbitkan secara elektronik oleh sistem ${esc(b.nama || 'Random Workshop')} dan sah tanpa tanda tangan basah.</span><span>${esc(r.orderNo || '')}</span></footer>
</div>`;
}

/* ---------- PDF ---------- */
const imgCache = {};
async function getImg(src) {
  if (imgCache[src]) return imgCache[src];
  const blob = await (await fetch(src)).blob();
  imgCache[src] = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
  return imgCache[src];
}
// Watermark logo bengkel di tengah halaman (transparan, di belakang isi)
export async function watermark(doc, W, H) {
  try {
    const img = await getImg('logo-badge.png');
    const s = Math.min(W, H) * 0.62;
    doc.setGState(new doc.GState({ opacity: 0.06 }));
    doc.addImage(img, 'PNG', (W - s) / 2, (H - s) / 2, s, s, 'wm', 'FAST');
    doc.setGState(new doc.GState({ opacity: 1 }));
  } catch {}
}
// jsPDF font standar hanya mendukung karakter Latin-1
const t = (s) => String(s ?? '').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');

// Kuitansi resmi PDF ukuran ½ A4 mendatar (210 × 148 mm = A5 landscape)
export async function receiptPDF(r, url) {
  await loadLibs();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'landscape' });
  const W = 210, H = 148, M = 10, R = W - M, CW = R - M;
  const INK = [17, 17, 19], GREY = [80, 80, 86], LINE = [150, 150, 155], YEL = [255, 232, 0], PALE = [255, 250, 214], STAMP = [29, 58, 138];
  const b = r.bengkel || {};
  const jual = r.jenis === 'jual';
  const kasir = showName(r.kasir) || '';
  const host = hostOf(url);
  const badge = await getImg('logo-badge.png').catch(() => null);
  let page = 1;

  const frame = async (cont) => {
    await watermark(doc, W, H);
    doc.setDrawColor(...INK); doc.setLineWidth(0.7); doc.rect(5, 5, W - 10, H - 10);
    doc.setLineWidth(0.2); doc.rect(6.3, 6.3, W - 12.6, H - 12.6);
    // kop
    if (badge) doc.addImage(badge, 'PNG', M, 8.6, 17, 17, 'badge', 'FAST');
    const ix = M + 20.5;
    doc.setTextColor(...INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(15.5);
    doc.text(t(String(b.nama || 'Random Workshop').toUpperCase()), ix, 13.8, { charSpace: 0.35 });
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8.3); doc.setTextColor(...GREY);
    doc.text(BRAND_TAG, ix, 17.6);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.6);
    if (b.alamat) doc.text(doc.splitTextToSize(t(b.alamat), 100)[0], ix, 21.2);
    doc.text(t([b.hp && 'Telp/WA ' + b.hp, host].filter(Boolean).join('   |   ')), ix, b.alamat ? 24.4 : 21.2);
    // kotak judul KUITANSI
    const bx = R - 60, bw = 60;
    doc.setDrawColor(...INK); doc.setLineWidth(0.5); doc.rect(bx, 8.6, bw, 17.4);
    doc.setFillColor(...INK); doc.rect(bx, 8.6, bw, 6.8, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5);
    doc.text(cont ? 'KUITANSI (lanjutan)' : 'KUITANSI', bx + bw / 2, 13.6, { align: 'center', charSpace: cont ? 0.2 : 1.6 });
    doc.setTextColor(...GREY); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.6);
    doc.text('No.', bx + 2.5, 19.4); doc.text('Tanggal', bx + 2.5, 23.8);
    doc.setTextColor(...INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
    doc.text(t(r.receiptNo), bx + 15, 19.4);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
    doc.text(t(fmtTgl(r.tanggal) + ', ' + fmtJam(r.tanggal)), bx + 15, 23.8);
    // garis kop ganda + aksen kuning
    doc.setDrawColor(...INK); doc.setLineWidth(0.9); doc.line(M, 28.6, R, 28.6);
    doc.setLineWidth(0.25); doc.line(M, 29.9, R, 29.9);
    doc.setFillColor(...YEL); doc.rect(M, 27.9, 46, 1.5, 'F');
    // kaki
    doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(M, H - 10.4, R, H - 10.4);
    doc.setFont('helvetica', 'italic'); doc.setFontSize(6.5); doc.setTextColor(...GREY);
    doc.text(t(`Kuitansi ini diterbitkan secara elektronik oleh sistem ${b.nama || 'Random Workshop'} dan sah tanpa tanda tangan basah.`), M, H - 7.6);
    doc.setFont('helvetica', 'normal');
    doc.text(t(`${r.orderNo || ''}   |   Hal. ${page}`), R, H - 7.6, { align: 'right' });
    return 35;
  };
  let y = await frame(false);

  // ---- isian resmi
  const LW = 33, VX = M + LW + 3;
  const label = (s, yy) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.8); doc.setTextColor(...GREY); doc.text(s, M, yy); doc.text(':', M + LW, yy); };
  const dots = (yy) => { doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.setLineDashPattern([0.4, 0.8], 0); doc.line(VX, yy, R, yy); doc.setLineDashPattern([], 0); };
  label('Sudah terima dari', y);
  doc.setTextColor(...INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.text(t(r.customerNama || 'Umum'), VX + 1, y);
  dots(y + 1.4); y += 6.4;
  // terbilang dalam pita
  doc.setFont('times', 'bolditalic'); doc.setFontSize(10.8);
  const tb = doc.splitTextToSize(t('# ' + terbilang(r.total) + ' #'), R - VX - 7);
  const bh = 2.6 + tb.length * 4.4;
  doc.setFillColor(...PALE); doc.rect(VX, y - 4.4, R - VX, bh, 'F');
  doc.setFillColor(...INK); doc.rect(VX, y - 4.4, 1.4, bh, 'F');
  label('Banyaknya uang', y);
  doc.setTextColor(...INK); doc.setFont('times', 'bolditalic'); doc.setFontSize(10.8); doc.text(tb, VX + 4, y);
  y += bh + 1.8;
  label('Untuk pembayaran', y);
  doc.setTextColor(...INK); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  const ut = doc.splitTextToSize(t(forText(r)), R - VX - 2).slice(0, 2);
  ut.forEach((ln, i) => { doc.text(ln, VX + 1, y + i * 4.4); dots(y + i * 4.4 + 1.4); });
  y += (ut.length - 1) * 4.4 + 4.6;

  // ---- data kendaraan (satu baris ringkas)
  const info = vehInfo(r).filter(([k]) => !['No. Polisi', 'Kendaraan', 'Metode bayar'].includes(k));
  let vx = VX + 1;
  info.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...GREY); doc.text(k + ':', vx, y);
    vx += doc.getTextWidth(k + ':') + 1.2;
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK); const vv = t(v); doc.text(vv, vx, y); vx += doc.getTextWidth(vv) + 6;
  });
  y += 3.2;

  // ---- tabel rincian bergaris
  const X = { no: M, ur: M + 9, qty: R - 76, hrg: R - 64, dis: R - 38, jml: R - 22 };
  const colsX = [X.no, X.ur, X.qty, X.hrg, X.dis, X.jml, R];
  const vlines = (y0, y1) => { doc.setDrawColor(...LINE); doc.setLineWidth(0.2); colsX.slice(1, -1).forEach((x) => doc.line(x, y0, x, y1)); };
  const head = () => {
    doc.setFillColor(...INK); doc.rect(M, y, CW, 6, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.3);
    const yy = y + 4.1;
    doc.text('NO', (X.no + X.ur) / 2, yy, { align: 'center' }); doc.text('URAIAN', X.ur + 2, yy);
    doc.text('QTY', (X.qty + X.hrg) / 2, yy, { align: 'center' }); doc.text('HARGA SATUAN', X.dis - 2, yy, { align: 'right' });
    doc.text('DISKON', X.jml - 2, yy, { align: 'right' }); doc.text('JUMLAH (Rp)', R - 2, yy, { align: 'right' });
    y += 6;
  };
  head();
  let tStart = y;
  const items = r.items || [];
  const closeTable = () => { doc.setDrawColor(...INK); doc.setLineWidth(0.4); doc.rect(M, tStart - 6, CW, y - tStart + 6); };
  for (let n = 0; n < Math.max(items.length, 1); n++) {
    const it = items[n];
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.6);
    const nm = it ? doc.splitTextToSize(t(it.nama), X.qty - X.ur - 4).slice(0, 2) : ['Tidak ada rincian'];
    const rh = 1.7 + nm.length * 3.7;
    if (y + rh > H - 12.5) {
      vlines(tStart, y); closeTable();
      doc.addPage('a5', 'landscape'); page++;
      y = (await frame(true)); head(); tStart = y;
    }
    if (n % 2) { doc.setFillColor(248, 248, 246); doc.rect(M, y, CW, rh, 'F'); }
    doc.setTextColor(...INK); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.6);
    const by = y + 3.85;
    doc.text(String(n + 1), (X.no + X.ur) / 2, by, { align: 'center' });
    doc.text(nm, X.ur + 2, by);
    if (it) {
      doc.text(num(it.qty), (X.qty + X.hrg) / 2, by, { align: 'center' });
      doc.text(num(it.harga), X.dis - 2, by, { align: 'right' });
      doc.text(it.diskon ? '(' + num(it.diskon) + ')' : '-', X.jml - 2, by, { align: 'right' });
      doc.setFont('helvetica', 'bold'); doc.text(num(it.qty * it.harga - (it.diskon || 0)), R - 2, by, { align: 'right' });
    }
    y += rh;
    doc.setDrawColor(200, 200, 204); doc.setLineWidth(0.15); doc.line(M, y, R, y);
  }
  vlines(tStart, y);
  // baris total
  const foot = [];
  if ((r.diskonItem || 0) + (r.diskon || 0)) foot.push(['Subtotal', num(r.subtotal)]);
  if (r.diskonItem) foot.push(['Diskon item', '(' + num(r.diskonItem) + ')']);
  if (r.diskon) foot.push(['Diskon nota', '(' + num(r.diskon) + ')']);
  foot.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.4); doc.setTextColor(...INK);
    doc.text(k, X.jml - 2, y + 3.4, { align: 'right' }); doc.text(v, R - 2, y + 3.4, { align: 'right' });
    doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(X.jml, y, X.jml, y + 4.7); y += 4.7;
  });
  doc.setFillColor(...PALE); doc.rect(X.dis, y, R - X.dis, 6.4, 'F');
  doc.setDrawColor(...INK); doc.setLineWidth(0.4); doc.line(X.dis, y, R, y);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...INK);
  doc.text('TOTAL', X.jml - 2, y + 4.5, { align: 'right' }); doc.text(num(r.total), R - 2, y + 4.5, { align: 'right' });
  doc.setLineWidth(0.2); doc.setDrawColor(...LINE); doc.line(X.jml, y, X.jml, y + 6.4);
  y += 6.4;
  doc.setDrawColor(...INK); doc.setLineWidth(0.4); doc.rect(M, tStart - 6, CW, y - tStart + 6);

  // ---- blok bawah: jumlah | verifikasi | tanda tangan
  const BH = 27;
  if (y + 2.6 + BH > H - 11) { doc.addPage('a5', 'landscape'); page++; y = await frame(true); }
  y += 2.6;
  // kiri: jumlah dibayar
  doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); doc.setTextColor(...GREY); doc.text('JUMLAH DIBAYAR', M, y + 1.5);
  const aw = 70;
  doc.setFillColor(...PALE); doc.rect(M, y + 3, aw, 11, 'F');
  doc.setDrawColor(...INK); doc.setLineWidth(0.7); doc.rect(M, y + 3, aw, 11);
  doc.setLineWidth(0.2); doc.rect(M + 1, y + 4, aw - 2, 9);
  doc.setFont('helvetica', 'bolditalic'); doc.setFontSize(15); doc.setTextColor(...INK);
  doc.text(t(amt(r.total)), M + aw / 2, y + 10.9, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.6); doc.setTextColor(...INK);
  doc.text(t(`Pembayaran: ${r.metodeBayar || '-'}  |  Diterima ${rp(r.dibayar)}  |  Kembali ${rp(r.kembali)}`), M, y + 18);
  const notes = [r.catatan && 'Catatan: ' + r.catatan, b.catatanNota].filter(Boolean);
  if (notes.length) {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(7); doc.setTextColor(...GREY);
    const nl = notes.flatMap((x) => doc.splitTextToSize(t(x), 84)).slice(0, 3);
    doc.text(nl, M, y + 21.3, { lineHeightFactor: 1.05 });
  }
  // tengah: QR verifikasi
  const qx = M + 88, qs = 19;
  const q = window.qrcode(0, 'M'); q.addData(url); q.make();
  const n = q.getModuleCount(), cell = qs / n;
  doc.setFillColor(0, 0, 0);
  for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) if (q.isDark(a, c)) doc.rect(qx + c * cell, y + 2 + a * cell, cell + 0.02, cell + 0.02, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...INK);
  doc.text('Verifikasi keaslian', qx + qs + 2.5, y + 5);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.6); doc.setTextColor(...GREY);
  doc.text(doc.splitTextToSize('Pindai kode QR untuk membuka kuitansi asli dari sistem bengkel.', 30), qx + qs + 2.5, y + 8.4);
  doc.setFont('courier', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...INK);
  doc.text(t(r.receiptNo), qx + qs + 2.5, y + 19.6);
  // kanan: tanda tangan + cap LUNAS
  const sx = R - 30;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2); doc.setTextColor(...INK);
  doc.text(t([b.kota, fmtTgl(r.tanggal)].filter(Boolean).join(', ')), sx, y + 1.5, { align: 'center' });
  doc.text('Penerima,', sx, y + 5.2, { align: 'center' });
  drawStamp(doc, sx + 10, y + 16.2, 9.6, STAMP, b.nama, r.tanggal);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.6); doc.setTextColor(...INK);
  const kn = t(kasir || '....................');
  doc.text(kn, sx, y + 23.6, { align: 'center' });
  const kw = Math.max(doc.getTextWidth(kn) + 6, 34);
  doc.setDrawColor(...INK); doc.setLineWidth(0.3); doc.line(sx - kw / 2, y + 24.6, sx + kw / 2, y + 24.6);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...GREY);
  doc.text(t('Kasir ' + (b.nama || '')), sx, y + 27.4, { align: 'center' });

  doc.setProperties({ title: 'Kuitansi ' + r.receiptNo, subject: 'Kuitansi pembayaran resmi', author: b.nama || 'Random Workshop', creator: 'Random Workshop' });
  return doc.output('blob');
}

// Cap LUNAS bulat di PDF: cincin ganda, nama bengkel melingkar, tanggal, kotak LUNAS (miring)
function drawStamp(doc, cx, cy, r, color, nama, iso) {
  const rot = -14 * Math.PI / 180;
  const P = (x, y) => [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)];
  doc.setGState(new doc.GState({ opacity: 0.85 }));
  doc.setDrawColor(...color); doc.setTextColor(...color); doc.setFillColor(255, 255, 255);
  doc.setLineWidth(0.6); doc.circle(cx, cy, r);
  doc.setLineWidth(0.2); doc.circle(cx, cy, r * 0.9); doc.circle(cx, cy, r * 0.55);
  const arc = (text, rad, fs, topSide) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(fs);
    const ws = [...text].map((ch) => doc.getTextWidth(ch) + 0.18);
    const tot = ws.reduce((a, b) => a + b, 0);
    let ang = (topSide ? -1 : 1) * (tot / rad) / 2;
    [...text].forEach((ch, i) => {
      const mid = ang + (topSide ? 1 : -1) * ws[i] / rad / 2;
      const a = (topSide ? -Math.PI / 2 : Math.PI / 2) + mid;
      const [px, py] = P(Math.cos(a) * rad, Math.sin(a) * rad);
      const deg = -((a + (topSide ? Math.PI / 2 : -Math.PI / 2)) * 180 / Math.PI) - (rot * 180 / Math.PI);
      doc.text(ch, px, py, { angle: deg, align: 'center', baseline: 'middle' });
      ang += (topSide ? 1 : -1) * ws[i] / rad;
    });
  };
  arc(t(String(nama || '').toUpperCase().slice(0, 24)), r * 0.74, 4.5, true);
  arc(t('* ' + (iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '') + ' *'), r * 0.74, 4.2, false);
  // kotak LUNAS diputar
  const bw = r * 1.75, bh = r * 0.42;
  const pts = [[-bw / 2, -bh / 2], [bw / 2, -bh / 2], [bw / 2, bh / 2], [-bw / 2, bh / 2]].map(([x, y]) => P(x, y));
  doc.setLineWidth(0.45); doc.setFillColor(255, 255, 255);
  doc.lines(pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]).concat([[pts[0][0] - pts[3][0], pts[0][1] - pts[3][1]]]), pts[0][0], pts[0][1], [1, 1], 'FD', true);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5);
  const lw = doc.getTextWidth('LUNAS') + 0.9 * 4;
  const [lx, ly] = P(-lw / 2, 1.3);
  doc.text('LUNAS', lx, ly, { angle: -rot * 180 / Math.PI, charSpace: 0.9 });
  doc.setGState(new doc.GState({ opacity: 1 }));
}

export const receiptFileName = (r) => `Kuitansi-${r.receiptNo}-${String(r.nopol || '').replace(/\s+/g, '')}.pdf`;
