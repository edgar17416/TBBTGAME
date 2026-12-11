const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const T = 16, MW = 64, MH = 48, VW = 320, VH = 240;

// ---------- Personajes (originales) ----------
const CH = [
  { n: 'Dr. Quark', skin: '#f1c27d', hair: '#4a2c10', shirt: '#e04040', spd: 1.2, line: 'Teóricamente, esto es trivial.' },
  { n: 'Lila',      skin: '#8d5524', hair: '#111111', shirt: '#40a0e0', spd: 1.4, line: 'Lo arreglo con cinta y soldadura.' },
  { n: 'Max',       skin: '#ffdbac', hair: '#d9a520', shirt: '#40c040', spd: 1.0, line: '¡Edición limitada! Es mía.' },
  { n: 'Nora',      skin: '#c68642', hair: '#7a1f5c', shirt: '#e0c040', spd: 1.6, line: 'Los datos nunca mienten.' }
];

// ---------- Mapa ----------
// 0 pasto, 1 camino, 2 agua, 3 pared, 4 piso, 5 árbol, 6 puerta
let seed = 7;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const map = Array.from({ length: MH }, () => Array(MW).fill(0));
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (rnd() < 0.08) map[y][x] = 5;
for (let y = 28; y < 39; y++) for (let x = 44; x < 55; x++) map[y][x] = 2;          // lago
for (let x = 0; x < MW; x++) { map[24][x] = 1; map[25][x] = 1; }                   // camino horizontal
for (let y = 0; y < MH; y++) map[y][32] = 1;                                       // camino vertical

const B = [
  { n: 'Apartamento',   x: 10, y: 14, w: 8,  h: 6, top: 0 },
  { n: 'Universidad',   x: 36, y: 12, w: 12, h: 8, top: 0 },
  { n: 'Tienda Cómics', x: 10, y: 30, w: 8,  h: 6, top: 1 },
  { n: 'Cafetería',     x: 24, y: 30, w: 8,  h: 6, top: 1 }
];
B.forEach(b => {
  for (let y = b.y; y < b.y + b.h; y++)
    for (let x = b.x; x < b.x + b.w; x++)
      map[y][x] = (x == b.x || y == b.y || x == b.x + b.w - 1 || y == b.y + b.h - 1) ? 3 : 4;
  const dx = b.x + (b.w >> 1), dy = b.top ? b.y : b.y + b.h - 1;
  map[dy][dx] = 6;
  const step = b.top ? -1 : 1;
  for (let y = dy + step; b.top ? y >= 25 : y <= 24; y += step) map[y][dx] = 1;
});

// ---------- Objetos y NPCs ----------
const items = [
  { n: 'Pizza',      x: 27, y: 33 },
  { n: 'Cómic raro', x: 13, y: 33 },
  { n: 'Fórmula',    x: 41, y: 15 },
  { n: 'Robot',      x: 14, y: 16 },
  { n: 'Café',       x: 50, y: 6 }
];
items.forEach(i => { if (map[i.y][i.x] == 5) map[i.y][i.x] = 0; });

const npcs = [
  { n: 'Profe Ada',     x: 30, y: 24, c: { skin: '#f1c27d', hair: '#aaa', shirt: '#8060c0' }, say: 'La fórmula está en la Universidad.' },
  { n: 'Barista Tito',  x: 26, y: 25, c: { skin: '#c68642', hair: '#222', shirt: '#c06030' }, say: 'La pizza huele desde la Cafetería.' },
  { n: 'Coleccionista', x: 12, y: 24, c: { skin: '#ffdbac', hair: '#a33', shirt: '#30a090' }, say: 'El cómic raro está en la tienda.' },
  { n: 'Vecina Rosa',   x: 20, y: 25, c: { skin: '#8d5524', hair: '#fff', shirt: '#e070a0' }, say: 'Un robot anda por el Apartamento.' },
  { n: 'Jardinero',     x: 47, y: 24, c: { skin: '#f1c27d', hair: '#642', shirt: '#508030' }, say: 'Un café caliente al norte, entre árboles.' }
];

// ---------- Estado ----------
const keys = {};
let state = 'select', ch, px = 32 * T, py = 25 * T + 8;
let tick = 0, got = 0, t0 = 0, endT = 0, dlg = '', dlgT = 0, moving = false, au;

// ---------- Sonido ----------
function beep(f, d) {
  if (!au) return;
  const o = au.createOscillator(), g = au.createGain();
  o.type = 'square'; o.frequency.value = f; g.gain.value = 0.05;
  o.connect(g); g.connect(au.destination);
  o.start(); o.stop(au.currentTime + d);
}

// ---------- Entrada ----------
addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (!au) au = new AudioContext();
  if (state === 'select' && ['1', '2', '3', '4'].includes(e.key)) {
    ch = CH[+e.key - 1]; state = 'play'; t0 = Date.now();
    beep(520, 0.1); dlg = ch.n + ': ' + ch.line; dlgT = 180;
  }
  if (state === 'win' && e.key === 'Enter') location.reload();
  if (state === 'play' && e.key.toLowerCase() === 'e') talk();
  if (e.key.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);

function talk() {
  const n = npcs.find(n => Math.hypot(px - (n.x * T + 8), py - (n.y * T + 8)) < 24);
  if (n) { dlg = n.n + ': ' + n.say; dlgT = 240; beep(330, 0.1); }
}

// ---------- Colisiones ----------
const solid = (x, y) => {
  const tx = x / T | 0, ty = y / T | 0;
  if (x < 0 || y < 0 || tx >= MW || ty >= MH) return true;
  const t = map[ty][tx];
  return t == 2 || t == 3 || t == 5;
};
const hit = (x, y) => solid(x - 5, y - 3) || solid(x + 5, y - 3) || solid(x - 5, y + 3) || solid(x + 5, y + 3);
function move(dx, dy) {
  if (!hit(px + dx, py)) px += dx;
  if (!hit(px, py + dy)) py += dy;
}

// ---------- Lógica ----------
function update() {
  let dx = 0, dy = 0;
  if (keys['a'] || keys['arrowleft']) dx--;
  if (keys['d'] || keys['arrowright']) dx++;
  if (keys['w'] || keys['arrowup']) dy--;
  if (keys['s'] || keys['arrowdown']) dy++;
  moving = !!(dx || dy);
  if (moving) { const k = ch.spd * (dx && dy ? 0.7 : 1); move(dx * k, 0); move(0, dy * k); }
  items.forEach(i => {
    if (!i.got && Math.hypot(px - (i.x * T + 8), py - (i.y * T + 8)) < 12) {
      i.got = 1; got++; beep(880, 0.15); dlg = '¡Conseguiste: ' + i.n + '!'; dlgT = 120;
    }
  });
  if (dlgT > 0) dlgT--;
  if (got === items.length) { state = 'win'; endT = (Date.now() - t0) / 1000 | 0; beep(1040, 0.4); }
}

// ---------- Dibujo ----------
function tile(t, x, y, tx, ty) {
  const col = { 0: (tx + ty) % 2 ? '#2d6a2d' : '#307030', 1: '#c9a65a', 2: '#2060c0', 3: '#6a4a3a', 4: '#d8c8a0', 5: '#2d6a2d', 6: '#5a3010' }[t];
  ctx.fillStyle = col; ctx.fillRect(x, y, T, T);
  if (t == 5) { ctx.fillStyle = '#5a3a1a'; ctx.fillRect(x + 6, y + 9, 4, 7); ctx.fillStyle = '#1a4a1a'; ctx.fillRect(x + 2, y + 1, 12, 9); }
  if (t == 2 && (tx + ty + (tick >> 5)) % 3 == 0) { ctx.fillStyle = '#60a0ff'; ctx.fillRect(x + 3, y + 6, 6, 1); }
}

function person(x, y, c, bob) {
  x |= 0; y = (y | 0) + (bob || 0);
  const r = (col, a, b, w, h) => { ctx.fillStyle = col; ctx.fillRect(x + a, y + b, w, h); };
  r(c.hair, 2, 0, 8, 4); r(c.skin, 2, 3, 8, 4);
  r('#000', 4, 4, 1, 1); r('#000', 7, 4, 1, 1);
  r(c.shirt, 1, 7, 10, 5); r('#223', 2, 12, 3, 2); r('#223', 7, 12, 3, 2);
}

function selectScreen() {
  ctx.fillStyle = '#102040'; ctx.fillRect(0, 0, VW, VH);
  ctx.font = '16px monospace'; ctx.fillStyle = '#ff0'; ctx.fillText('NERD VALLEY', 90, 40);
  ctx.font = '8px monospace'; ctx.fillStyle = '#fff'; ctx.fillText('Elige tu personaje (1-4)', 100, 60);
  CH.forEach((c, i) => {
    const x = 30 + i * 70;
    ctx.save(); ctx.translate(x, 90); ctx.scale(3, 3); person(0, 0, c, 0); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.fillText((i + 1) + '. ' + c.n, x - 6, 150);
    ctx.fillStyle = '#8f8'; ctx.fillText('Vel: ' + c.spd, x, 162);
  });
}

function draw() {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH);
  if (state === 'select') return selectScreen();

  const cx = Math.max(0, Math.min(MW * T - VW, px - VW / 2)) | 0;
  const cy = Math.max(0, Math.min(MH * T - VH, py - VH / 2)) | 0;
  for (let ty = cy / T | 0; ty <= (cy + VH) / T; ty++)
    for (let tx = cx / T | 0; tx <= (cx + VW) / T; tx++)
      if (map[ty] && map[ty][tx] !== undefined) tile(map[ty][tx], tx * T - cx, ty * T - cy, tx, ty);

  ctx.font = '8px monospace'; ctx.fillStyle = '#fff';
  B.forEach(b => ctx.fillText(b.n, b.x * T - cx + 4, b.y * T - cy - 3));
  items.forEach(i => {
    if (i.got) return;
    ctx.fillStyle = (tick >> 4) % 2 ? '#ff0' : '#f80';
    ctx.fillRect(i.x * T - cx + 4, i.y * T - cy + 4, 8, 8);
  });
  npcs.forEach(n => person(n.x * T + 2 - cx, n.y * T - 6 - cy, n.c, 0));
  person(px - cx - 6, py - cy - 14, ch, moving ? (tick >> 3) % 2 : 0);

  ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(0, 0, VW, 14);
  ctx.fillStyle = '#fff';
  ctx.fillText(`${ch.n}   Objetos ${got}/${items.length}   ${state === 'win' ? endT : (Date.now() - t0) / 1000 | 0}s`, 6, 10);

  if (dlgT > 0) {
    ctx.fillStyle = '#000'; ctx.fillRect(8, VH - 30, VW - 16, 24);
    ctx.strokeStyle = '#fff'; ctx.strokeRect(8.5, VH - 29.5, VW - 17, 23);
    ctx.fillStyle = '#fff'; ctx.fillText(dlg, 14, VH - 14);
  }
  if (state === 'win') {
    ctx.fillStyle = 'rgba(0,0,0,.8)'; ctx.fillRect(40, 80, 240, 80);
    ctx.fillStyle = '#ff0'; ctx.font = '14px monospace'; ctx.fillText('¡Misión cumplida!', 80, 110);
    ctx.font = '8px monospace'; ctx.fillStyle = '#fff';
    ctx.fillText('Tiempo: ' + endT + ' s', 125, 128);
    ctx.fillText('Enter para jugar de nuevo', 100, 146);
  }
}

function loop() { tick++; if (state === 'play') update(); draw(); requestAnimationFrame(loop); }
loop();
