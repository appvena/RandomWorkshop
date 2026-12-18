// Struk printer termal 80 mm / 58 mm — Random Workshop · Copyright © SRISP 2026
//
// Satu "model struk" dipakai untuk semua cara cetak:
//   1. Bluetooth langsung (Web Bluetooth + perintah ESC/POS) — Chrome Android / PC, printer BLE
//   2. Aplikasi RawBT (Android) — untuk printer Bluetooth klasik yang tidak terbaca Web Bluetooth
//   3. PDF struk (lebar 80/58 mm, panjang mengikuti isi) — bisa dibagikan ke aplikasi printer
//   4. Printer sistem (window.print dengan ukuran kertas termal)
import { rp, num, fmtDT } from './util.js';
import { terbilang } from './receipt.js';

export const SIZES = {
  80: { cols: 48, dots: 576, mm: 80, margin: 4, label: '80 mm' },
  58: { cols: 32, dots: 384, mm: 58, margin: 4.5, label: '58 mm (±50 mm area cetak)' },
};
export const sizeOf = (s) => SIZES[String(s) === '58' ? 58 : 80];

/* ---------------- model struk ---------------- */
// d: data ternormalisasi (lihat strukFromOrder / strukFromReceipt di app.js)
export function buildStruk(d) {
  const L = [];
  const kw = d.kind === 'kuitansi';
  const b = d.bengkel || {};
  L.push({ t: 'logo' });
  L.push({ t: 'text', s: String(b.nama || 'Random Workshop').toUpperCase(), align: 1, bold: 1, big: 1 });
  L.push({ t: 'text', s: 'Bengkel & Servis Motor - Mobil', align: 1 });
  if (b.alamat) L.push({ t: 'text', s: b.alamat, align: 1 });
  if (b.hp) L.push({ t: 'text', s: 'Telp/WA ' + b.hp, align: 1 });
  L.push({ t: 'hr', ch: '=' });
  if (kw) {
    L.push({ t: 'text', s: ' KUITANSI ', align: 1, bold: 1, big: 1, inv: 1 });
    L.push({ t: 'text', s: 'BUKTI PEMBAYARAN SAH', align: 1, bold: 1 });
  } else {
    L.push({ t: 'text', s: d.title || 'NOTA SERVIS', align: 1, bold: 1, big: 1 });
    L.push({ t: 'text', s: d.status === 'lunas' ? 'Rincian pekerjaan (sudah dibayar)' : d.status === 'selesai' ? '*** BELUM DIBAYAR ***' : '*** ESTIMASI - dapat berubah ***', align: 1 });
  }
  L.push({ t: 'hr' });
  L.push({ t: 'kv', k: kw ? 'No. Kuitansi' : 'No.', v: d.no });
  if (kw && d.orderNo) L.push({ t: 'kv', k: 'No. WO', v: d.orderNo });
  L.push({ t: 'kv', k: 'Tanggal', v: fmtDT(d.tanggal) });
  L.push({ t: 'kv', k: 'Pelanggan', v: d.customerNama || 'Umum' });
  if (d.hp) L.push({ t: 'kv', k: 'No. HP', v: d.hp });
  if (d.nopol) {
    L.push({ t: 'kv', k: 'No. Polisi', v: d.nopol, bold: 1 });
    L.push({ t: 'kv', k: 'Kendaraan', v: `${d.jenisKend === 'mobil' ? 'Mobil' : 'Motor'} ${d.kendaraan || ''}`.trim() });
    if (d.km) L.push({ t: 'kv', k: 'Kilometer', v: num(d.km) + ' km' });
    if (d.mekanik) L.push({ t: 'kv', k: 'Mekanik', v: d.mekanik });
  }
  if (!kw && d.keluhan) L.push({ t: 'kv', k: 'Keluhan', v: d.keluhan });
  L.push({ t: 'hr' });
  (d.items || []).forEach((i, n) => L.push({ t: 'item', n: n + 1, nama: i.nama, qty: i.qty, harga: i.harga, diskon: i.diskon || 0, jenis: i.type }));
  if (!(d.items || []).length) L.push({ t: 'text', s: '(belum ada rincian)', align: 1 });
  L.push({ t: 'hr' });
  if (d.diskonItem || d.diskon) {
    L.push({ t: 'kv', k: 'Subtotal', v: rp(d.subtotal), r: 1 });
    if (d.diskonItem) L.push({ t: 'kv', k: 'Diskon item', v: '-' + rp(d.diskonItem), r: 1 });
    if (d.diskon) L.push({ t: 'kv', k: 'Diskon nota', v: '-' + rp(d.diskon), r: 1 });
  }
  L.push({ t: 'kv', k: 'TOTAL', v: rp(d.total), r: 1, bold: 1, big: 1 });
  if (d.status === 'lunas') {
    L.push({ t: 'kv', k: 'Bayar (' + (d.metodeBayar || '-') + ')', v: rp(d.dibayar), r: 1 });
    L.push({ t: 'kv', k: 'Kembali', v: rp(d.kembali), r: 1 });
  }
  if (kw) {
    L.push({ t: 'hr' });
    L.push({ t: 'text', s: 'Terbilang:', bold: 1 });
    L.push({ t: 'text', s: '# ' + terbilang(d.total) + ' #' });
    L.push({ t: 'feed' });
    L.push({ t: 'text', s: ' LUNAS / PAID ', align: 1, bold: 1, big: 1, inv: 1 });
    if (d.kasir) L.push({ t: 'text', s: 'Kasir: ' + d.kasir, align: 1 });
    if (d.url) {
      L.push({ t: 'feed' });
      L.push({ t: 'qr', data: d.url });
      L.push({ t: 'text', s: 'Pindai QR untuk verifikasi keaslian', align: 1 });
    }
  } else {
    L.push({ t: 'feed' });
    L.push({ t: 'text', s: 'Nota ini BUKAN bukti pembayaran.', align: 1 });
    L.push({ t: 'text', s: 'Bukti bayar resmi = KUITANSI.', align: 1 });
  }
  if (d.catatan) { L.push({ t: 'hr' }); L.push({ t: 'text', s: 'Catatan: ' + d.catatan }); }
  if (b.catatanNota) { L.push({ t: 'hr' }); L.push({ t: 'text', s: b.catatanNota, align: 1 }); }
  L.push({ t: 'text', s: 'Cek status servis: ' + (d.host || 'randomworkshop.web.id'), align: 1 });
  L.push({ t: 'text', s: 'Terima kasih', align: 1, bold: 1 });
  return { kind: d.kind, lines: L };
}

/* ---------------- teks rata kolom ---------------- */
export const ascii = (s) => String(s ?? '').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[·•]/g, '-')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, '');
const wrap = (s, w) => {
  const out = []; let line = '';
  for (const word of ascii(s).split(/\s+/).filter(Boolean)) {
    if (word.length > w) { if (line) out.push(line); for (let i = 0; i < word.length; i += w) out.push(word.slice(i, i + w)); line = ''; continue; }
    if ((line + ' ' + word).trim().length > w) { out.push(line); line = word; } else line = (line + ' ' + word).trim();
  }
  if (line || !out.length) out.push(line);
  return out;
};
const lr = (l, r, w) => { l = ascii(l); r = ascii(r); const sp = w - l.length - r.length; return sp >= 1 ? l + ' '.repeat(sp) + r : null; };

// Ubah model menjadi baris teks per lebar kertas (dipakai ESC/POS, PDF, HTML)
export function layout(model, size) {
  const W = sizeOf(size).cols, out = [];
  for (const x of model.lines) {
    const w = x.big ? Math.floor(W / 2) : W;
    if (x.t === 'text') wrap(x.s, w).forEach((s) => out.push({ s, align: x.align || 0, bold: x.bold, big: x.big, inv: x.inv }));
    else if (x.t === 'hr') out.push({ s: (x.ch || '-').repeat(W) });
    else if (x.t === 'feed') out.push({ s: '' });
    else if (x.t === 'logo' || x.t === 'qr') out.push({ ...x });
    else if (x.t === 'kv') {
      if (x.r) { const s = lr(x.k, x.v, w); out.push(s ? { s, bold: x.bold, big: x.big } : { s: ascii(x.k), bold: x.bold }, ...(s ? [] : [{ s: ascii(x.v).padStart(w), bold: x.bold, big: x.big }])); continue; }
      const kw = W >= 40 ? 12 : 10;
      const lines = wrap(x.v, W - kw - 2);
      lines.forEach((v, i) => out.push({ s: (i ? '' : ascii(x.k)).padEnd(kw) + (i ? '  ' : ': ') + v, bold: x.bold && i === 0 }));
    } else if (x.t === 'item') {
      const jml = x.qty * x.harga - x.diskon;
      const head = `${x.n}. `;
      wrap(x.nama, W - head.length).forEach((s, i) => out.push({ s: (i ? ' '.repeat(head.length) : head) + s }));
      const left = ' '.repeat(head.length) + `${num(x.qty)} x ${num(x.harga)}`;
      out.push({ s: lr(left, num(jml), W) || left });
      if (x.diskon) out.push({ s: lr(' '.repeat(head.length) + 'diskon', '-' + num(x.diskon), W) });
    }
  }
  return out;
}

/* ---------------- ESC/POS ---------------- */
const ESC = 0x1b, GS = 0x1d;
async function logoRaster(dots, src = 'logo-badge.png') {
  const img = new Image(); img.src = src; await img.decode();
  const w = Math.min(Math.round(dots * 0.42), 240) & ~7, h = w;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data, bw = w / 8, data = new Uint8Array(bw * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    // kuning logo dibuat putih, hitam tetap hitam
    if (lum < 110) data[y * bw + (x >> 3)] |= 0x80 >> (x & 7);
  }
  return [GS, 0x76, 0x30, 0x00, bw & 255, bw >> 8, h & 255, h >> 8, ...data];
}
export async function toEscPos(model, size, { logo = true } = {}) {
  const Z = sizeOf(size), out = [ESC, 0x40, ESC, 0x74, 0x00];
  const push = (...a) => a.forEach((v) => (Array.isArray(v) ? out.push(...v) : out.push(v)));
  const txt = (s) => push([...ascii(s)].map((c) => c.charCodeAt(0)), 0x0a);
  for (const x of layout(model, size)) {
    if (x.t === 'logo') { if (logo) { try { push(ESC, 0x61, 1, await logoRaster(Z.dots), 0x0a); } catch {} } continue; }
    if (x.t === 'qr') {
      const d = [...new TextEncoder().encode(x.data)], len = d.length + 3;
      push(ESC, 0x61, 1, GS, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0, GS, 0x28, 0x6b, 3, 0, 0x31, 0x43, size == 58 ? 5 : 6,
        GS, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31, GS, 0x28, 0x6b, len & 255, len >> 8, 0x31, 0x50, 0x30, d, GS, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30, 0x0a);
      continue;
    }
    push(ESC, 0x61, x.align || 0, ESC, 0x45, x.bold ? 1 : 0, GS, 0x21, x.big ? 0x11 : 0, GS, 0x42, x.inv ? 1 : 0);
    txt(x.s);
  }
  push(GS, 0x42, 0, GS, 0x21, 0, ESC, 0x45, 0, ESC, 0x61, 0, ESC, 0x64, 4, GS, 0x56, 0x42, 0x00);
  return new Uint8Array(out);
}

/* ---------------- Bluetooth langsung (Web Bluetooth) ---------------- */
const BT_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb', '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb', '0000ae00-0000-1000-8000-00805f9b34fb', '0000ff12-0000-1000-8000-00805f9b34fb',
];
export const btSupported = () => !!navigator.bluetooth;
let bt = { device: null, ch: null };
export const btName = () => bt.device?.name || (() => { try { return localStorage.getItem('rw_bt_name') || ''; } catch { return ''; } })();

async function findWritable(server) {
  for (const svc of await server.getPrimaryServices()) {
    let chars = [];
    try { chars = await svc.getCharacteristics(); } catch { continue; }
    const c = chars.find((c) => c.properties.writeWithoutResponse || c.properties.write);
    if (c) return c;
  }
  throw new Error('Printer tidak menyediakan jalur cetak Bluetooth (BLE). Gunakan opsi RawBT.');
}
export async function btConnect(force = false) {
  if (!btSupported()) throw new Error('Browser ini tidak mendukung Bluetooth langsung. Gunakan Chrome di Android/PC, atau opsi RawBT / PDF.');
  if (!force && bt.device?.gatt?.connected && bt.ch) return bt;
  let device = force ? null : bt.device;
  if (!device && !force && navigator.bluetooth.getDevices) {
    try { const id = localStorage.getItem('rw_bt_id'); device = (await navigator.bluetooth.getDevices()).find((d) => d.id === id) || null; } catch {}
  }
  if (!device) device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BT_SERVICES });
  const server = await device.gatt.connect();
  const ch = await findWritable(server);
  bt = { device, ch };
  try { localStorage.setItem('rw_bt_id', device.id); localStorage.setItem('rw_bt_name', device.name || 'Printer'); } catch {}
  return bt;
}
export async function btPrint(bytes, { force = false, onProgress } = {}) {
  const { ch } = await btConnect(force);
  const noResp = ch.properties.writeWithoutResponse;
  let chunk = 180;
  for (let i = 0; i < bytes.length;) {
    const part = bytes.slice(i, i + chunk);
    try {
      if (noResp && ch.writeValueWithoutResponse) await ch.writeValueWithoutResponse(part);
      else await (ch.writeValueWithResponse ? ch.writeValueWithResponse(part) : ch.writeValue(part));
      i += part.length;
      onProgress?.(i / bytes.length);
      if (noResp) await new Promise((r) => setTimeout(r, 18));
    } catch (e) {
      if (chunk > 20) { chunk = 20; continue; }   // MTU kecil: ulangi dengan potongan 20 byte
      throw e;
    }
  }
}

/* ---------------- RawBT (Android, printer Bluetooth klasik) ---------------- */
export function rawbtUrl(bytes) {
  let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return 'rawbt:base64,' + btoa(s);
}

/* ---------------- PDF struk ---------------- */
export async function toPDF(model, size, { logo = true } = {}) {
  const Z = sizeOf(size);
  const rows = layout(model, size);
  const { jsPDF } = window.jspdf;
  const fs = 7.1, lh = 3.25, W = Z.mm, M = Z.margin;
  const cw = (W - 2 * M) / Z.cols;           // lebar 1 karakter (mm)
  const logoMm = W * 0.3, qrMm = W * 0.42;
  let H = M + 4;
  rows.forEach((x) => { H += x.t === 'logo' ? (logo ? logoMm + 2 : 0) : x.t === 'qr' ? qrMm + 2 : x.big ? lh * 1.9 : lh; });
  const doc = new jsPDF({ unit: 'mm', format: [W, Math.max(H + 6, 60)], orientation: 'portrait' });
  let y = M;
  for (const x of rows) {
    if (x.t === 'logo') {
      if (!logo) continue;
      try { const img = await fetch('logo-badge.png').then((r) => r.blob()).then((b) => new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); })); doc.addImage(img, 'PNG', (W - logoMm) / 2, y, logoMm, logoMm); } catch {}
      y += logoMm + 2; continue;
    }
    if (x.t === 'qr') {
      const q = window.qrcode(0, 'M'); q.addData(x.data); q.make();
      const n = q.getModuleCount(), c = qrMm / n, x0 = (W - qrMm) / 2;
      doc.setFillColor(0, 0, 0);
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) doc.rect(x0 + k * c, y + r * c, c + 0.01, c + 0.01, 'F');
      y += qrMm + 2; continue;
    }
    const big = !!x.big, h = big ? lh * 1.9 : lh;
    y += h * 0.78;
    doc.setFont('courier', x.bold || big ? 'bold' : 'normal');
    doc.setFontSize(big ? fs * 2 : fs);
    const s = x.s, chars = s.length * (big ? 2 : 1);
    const tx = x.align === 1 ? M + ((Z.cols - chars) * cw) / 2 : x.align === 2 ? W - M - chars * cw : M;
    if (x.inv) { doc.setFillColor(0, 0, 0); doc.rect(tx - 0.6, y - h * 0.72, chars * cw + 1.2, h * 0.95, 'F'); doc.setTextColor(255, 255, 255); }
    doc.text(s, tx, y, { charSpace: 0 });
    // paksa lebar karakter monospace agar kolom rata
    doc.setTextColor(0, 0, 0);
    y += h * 0.22;
  }
  doc.setProperties({ title: (model.kind === 'kuitansi' ? 'Struk Kuitansi' : 'Struk Nota') + ' ' + Z.label });
  return doc.output('blob');
}

/* ---------------- HTML (pratinjau & printer sistem) ---------------- */
const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function toHTML(model, size, { logo = true } = {}) {
  const Z = sizeOf(size);
  return `<div class="struk s${Z.mm}">${layout(model, size).map((x) => {
    if (x.t === 'logo') return logo ? '<div class="st-logo"><img src="logo-badge.png" alt=""></div>' : '';
    if (x.t === 'qr') { try { const q = window.qrcode(0, 'M'); q.addData(x.data); q.make(); return `<div class="st-qr">${q.createSvgTag(3, 0)}</div>`; } catch { return ''; } }
    return `<div class="st-l${x.align === 1 ? ' st-c' : x.align === 2 ? ' st-r' : ''}${x.bold ? ' st-b' : ''}${x.big ? ' st-big' : ''}${x.inv ? ' st-inv' : ''}"><span>${escH(x.s) || '&nbsp;'}</span></div>`;
  }).join('')}</div>`;
}
export const STRUK_CSS = `
.struk{box-sizing:border-box;font:12px/1.3 "Courier New",Courier,"Liberation Mono",monospace;color:#000;background:#fff;white-space:pre;}
.struk *{box-sizing:border-box}.struk.s80{width:80mm;padding:0 4mm}.struk.s58{width:58mm;padding:0 4.5mm}
.struk.s80 .st-l{font-size:calc(72mm/48/.6)}.struk.s58 .st-l{font-size:calc(49mm/32/.6)}
.st-l{overflow:hidden;font-family:"Courier New",Courier,"Liberation Mono",monospace;font-style:normal}.st-l.st-c{text-align:center}.st-l.st-r{text-align:right}.st-l.st-b{font-weight:700}
.st-l.st-big{font-size:calc(2 * 72mm/48/.6)!important;font-weight:700;line-height:1.15}.struk.s58 .st-l.st-big{font-size:calc(2 * 49mm/32/.6)!important}
.st-l.st-inv span{background:#000;color:#fff;padding:0 .2em}
.st-logo{text-align:center;margin:2mm 0 1mm}.st-logo img{width:30%;filter:grayscale(1) contrast(1.6)}
.st-qr{text-align:center;margin:1mm 0}.st-qr svg{width:42%;height:auto}`;

export function printSystem(model, size, opts) {
  const Z = sizeOf(size);
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(fr);
  const base = new URL('.', location.href).href;
  fr.contentDocument.open();
  fr.contentDocument.write(`<!doctype html><html><head><base href="${base}"><style>@page{size:${Z.mm}mm auto;margin:0}html,body{margin:0;padding:0;background:#fff}${STRUK_CSS}</style></head><body>${toHTML(model, size, opts)}</body></html>`);
  fr.contentDocument.close();
  const go = () => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 4000); };
  const imgs = [...fr.contentDocument.images];
  Promise.all(imgs.map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })))).then(() => setTimeout(go, 150));
}
