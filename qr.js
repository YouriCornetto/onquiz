// Kleine QR-generator (bytemodus, foutcorrectie M, versie 1 t/m 10).
window.makeQR = function (text) {
  const data = [...new TextEncoder().encode(text)];
  // [ecc per blok, blokken groep 1, data per blok, blokken groep 2, data per blok]
  const T = [, [10,1,16,0,0],[16,1,28,0,0],[26,1,44,0,0],[18,2,32,0,0],[24,2,43,0,0],[16,4,27,0,0],[18,4,31,0,0],[22,2,38,2,39],[22,3,36,2,37],[26,4,43,1,44]];
  const AL = [, [], [6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
  let v = 1, cap;
  for (; v <= 10; v++) { const t = T[v]; cap = t[1]*t[2] + t[3]*t[4]; if (data.length * 8 + 4 + (v < 10 ? 8 : 16) <= cap * 8) break; }
  if (v > 10) throw new Error("Adres te lang voor QR");
  const bits = []; const put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); };
  put(4, 4); put(data.length, v < 10 ? 8 : 16); data.forEach(b => put(b, 8));
  for (let i = 0; i < 4 && bits.length < cap * 8; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let p = 0; cw.length < cap; p++) cw.push(p % 2 ? 0x11 : 0xEC);
  const E = [], L = []; for (let i = 0, x = 1; i < 255; i++) { E[i] = x; L[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  const mul = (a, b) => a && b ? E[(L[a] + L[b]) % 255] : 0;
  const [ec, b1, d1, b2, d2] = T[v];
  let g = [1]; for (let i = 0; i < ec; i++) { const n = Array(g.length + 1).fill(0); g.forEach((c, j) => { n[j] ^= c; n[j + 1] ^= mul(c, E[i]); }); g = n; }
  const blocks = []; let o = 0;
  for (let i = 0; i < b1 + b2; i++) { const n = i < b1 ? d1 : d2, d = cw.slice(o, o + n); o += n;
    const r = d.concat(Array(ec).fill(0)); for (let k = 0; k < n; k++) { const f = r[k]; if (f) g.forEach((c, j) => r[k + j] ^= mul(c, f)); }
    blocks.push([d, r.slice(n)]); }
  const out = []; for (let i = 0; i < Math.max(d1, d2); i++) blocks.forEach(b => i < b[0].length && out.push(b[0][i]));
  for (let i = 0; i < ec; i++) blocks.forEach(b => out.push(b[1][i]));
  const N = 17 + 4 * v, M = Array.from({ length: N }, () => Array(N).fill(null));
  const fn = (r, c, x) => { if (r >= 0 && c >= 0 && r < N && c < N) M[r][c] = x ? 3 : 2; };
  [[0,0],[0,N-7],[N-7,0]].forEach(([r, c]) => { for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++)
    fn(r+i, c+j, i>=0&&i<7&&j>=0&&j<7&&(i===0||i===6||j===0||j===6||(i>1&&i<5&&j>1&&j<5))); });
  AL[v].forEach(r => AL[v].forEach(c => { if (M[r][c] !== null) return; for (let i=-2;i<3;i++) for (let j=-2;j<3;j++) fn(r+i,c+j,Math.max(Math.abs(i),Math.abs(j))!==1); }));
  for (let i = 8; i < N - 8; i++) { fn(6, i, i % 2 === 0); fn(i, 6, i % 2 === 0); }
  const format = m => { let d = m, r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537); const f = ((d << 10) | r) ^ 0x5412, b = i => (f >> i) & 1;
    for (let i=0;i<6;i++) fn(i,8,b(i)); fn(7,8,b(6)); fn(8,8,b(7)); fn(8,7,b(8)); for (let i=9;i<15;i++) fn(8,14-i,b(i));
    for (let i=0;i<8;i++) fn(8,N-1-i,b(i)); for (let i=8;i<15;i++) fn(N-15+i,8,b(i)); fn(N-8,8,1); };
  format(0);
  if (v > 6) { let r = v; for (let i=0;i<12;i++) r = (r<<1) ^ ((r>>11)*0x1f25); const f = (v<<12)|r;
    for (let i=0;i<18;i++) { const x=(f>>i)&1, a=N-11+i%3, b=Math.floor(i/3); fn(a,b,x); fn(b,a,x); } }
  const flat = []; out.forEach(b => { for (let i = 7; i >= 0; i--) flat.push((b >> i) & 1); });
  let k = 0; for (let c = N - 1; c > 0; c -= 2) { if (c === 6) c = 5; for (let s = 0; s < N; s++) for (let j = 0; j < 2; j++) {
    const x = c - j, up = ((c + 1) & 2) === 0, r = up ? N - 1 - s : s; if (M[r][x] === null) { const bit = flat[k++] || 0; M[r][x] = bit ^ ((r + x) % 2 === 0 ? 1 : 0); } } }
  return M.map(r => r.map(x => x & 1));
};
