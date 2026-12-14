// Jam digital LED 7-segmen (miring/italic) untuk latar halaman depan
// Random Workshop · Copyright © SRISP 2026
// Ringan: tanpa font tambahan, hanya mengganti class saat angka berubah, berhenti saat tab tidak terlihat.
const MAP = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const SEG = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const HARI = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];
const BLN = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];

const digit = (cls = '') => `<span class="sd ${cls}">${SEG.map((s) => `<i class="s ${s}"></i>`).join('')}</span>`;

export function setupLedClock(root = document.querySelector('[data-ledclock]')) {
  if (!root) return;
  root.innerHTML = `<div class="lc-face">
      <div class="lc-row">${digit()}${digit()}<span class="lc-col"><i></i><i></i></span>${digit()}${digit()}<span class="lc-sec">${digit('sm')}${digit('sm')}</span></div>
      <div class="lc-date"><span data-d></span><b data-tz></b></div>
    </div>`;
  const ds = [...root.querySelectorAll('.sd')];
  const col = root.querySelector('.lc-col');
  const dEl = root.querySelector('[data-d]'), tzEl = root.querySelector('[data-tz]');
  const last = [];
  const set = (i, n) => {
    if (last[i] === n) return;
    last[i] = n;
    const on = MAP[n];
    ds[i].querySelectorAll('.s').forEach((s) => s.classList.toggle('on', on.includes(s.classList[1])));
  };
  let timer = 0;
  const tick = () => {
    const t = new Date();
    const str = String(t.getHours()).padStart(2, '0') + String(t.getMinutes()).padStart(2, '0') + String(t.getSeconds()).padStart(2, '0');
    [...str].forEach((c, i) => set(i, +c));
    col.classList.toggle('on', t.getSeconds() % 2 === 0);
    dEl.textContent = `${HARI[t.getDay()]} · ${String(t.getDate()).padStart(2, '0')} ${BLN[t.getMonth()]} ${t.getFullYear()}`;
    const off = -t.getTimezoneOffset() / 60;
    tzEl.textContent = off === 7 ? 'WIB' : off === 8 ? 'WITA' : off === 9 ? 'WIT' : 'GMT' + (off >= 0 ? '+' : '') + off;
    timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
  };
  tick();
  document.addEventListener('visibilitychange', () => { clearTimeout(timer); if (!document.hidden) tick(); });
}
