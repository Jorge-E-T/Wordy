/* =========================================================
   WORDY — game logic
   Everything is saved in the browser (localStorage), so scores,
   streaks, prizes and settings carry over between sessions.
   ========================================================= */
(() => {
'use strict';

const $ = s => document.querySelector(s);
const LENGTHS = [4, 5, 6, 7, 8];
const SAVE_KEY = 'wordy.save.v1';
const EPOCH = Date.UTC(2026, 0, 1);

/* ---------------- Words ---------------- */
const WL = window.WORDY_WORDS;
const wordCache = {};
function chunk(str, n) { const out = new Array(str.length / n); for (let i = 0; i < out.length; i++) out[i] = str.substr(i * n, n); return out; }
function lists(n) {
  if (!wordCache[n]) wordCache[n] = { answers: chunk(WL[n].a, n), valid: new Set(chunk(WL[n].v, n)) };
  return wordCache[n];
}
const TOTAL_WORDS = LENGTHS.reduce((s, n) => s + WL[n].v.length / n, 0);

/* ---------------- Random ---------------- */
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

const dailyOrders = {};
function dailyAnswer(n, day) {
  if (!dailyOrders[n]) {
    const a = [...lists(n).answers]; const r = mulberry32(hashStr('wordy-daily-' + n));
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    dailyOrders[n] = a;
  }
  const o = dailyOrders[n]; return o[((day % o.length) + o.length) % o.length];
}
function dateKey(d = new Date()) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dayNumber(d = new Date()) { return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5); }

/* ---------------- Config ---------------- */
const DIFFS = {
  relaxed: { name: 'Relaxed', extra: 1, mult: 0.75, hard: false, hints: true, desc: 'One extra guess. Hints allowed. ×0.75 points.' },
  normal:  { name: 'Normal',  extra: 0, mult: 1,    hard: false, hints: true, desc: 'Classic rules. Hints allowed. ×1 points.' },
  hard:    { name: 'Hard',    extra: 0, mult: 1.5,  hard: true,  hints: true, desc: 'Found letters must be reused. ×1.5 points.' },
  expert:  { name: 'Expert',  extra: -1, mult: 2.5, hard: true,  hints: false, desc: 'One fewer guess, hard rules, no hints. ×2.5 points.' },
};
const baseGuesses = n => (n <= 5 ? 6 : 7);

const THEMES = {
  aurora:   { name: 'Aurora',    price: 0,   c: ['#24124d', '#22c55e', '#eab308', '#a78bfa'] },
  daylight: { name: 'Daylight',  price: 0,   c: ['#fdf6ec', '#16a34a', '#d97706', '#ea580c'] },
  ocean:    { name: 'Ocean',     price: 0,   c: ['#064e6e', '#10b981', '#f59e0b', '#38bdf8'] },
  classic:  { name: 'Classic',   price: 0,   c: ['#121213', '#538d4e', '#b59f3b', '#3a3a3c'] },
  sunset:   { name: 'Sunset',    price: 150, c: ['#5b1733', '#f97316', '#facc15', '#fb7185'] },
  forest:   { name: 'Forest',    price: 150, c: ['#163a24', '#4ade80', '#fbbf24', '#86efac'] },
  candy:    { name: 'Candy',     price: 200, c: ['#ffe4f1', '#34d399', '#f9a8d4', '#8b5cf6'] },
  sakura:   { name: 'Sakura',    price: 250, c: ['#4a1f3d', '#f472b6', '#c084fc', '#f9a8d4'] },
  neon:     { name: 'Neon',      price: 300, c: ['#0b0326', '#00e676', '#ff00e5', '#00f0ff'] },
  terminal: { name: 'Terminal',  price: 300, c: ['#031403', '#00c932', '#c8b400', '#00ff41'] },
  cosmic:   { name: 'Cosmic',    price: 450, c: ['#1b0036', '#4cc9f0', '#f72585', '#f8f32b'] },
  midnight: { name: 'Midnight Gold', price: 600, c: ['#1c1608', '#d4a017', '#9c7b3c', '#f5d76e'] },
};
const SKINS = {
  flat:   { name: 'Flat',   price: 0,   icon: '⬜', desc: 'Clean and simple.' },
  glossy: { name: 'Glossy', price: 200, icon: '🫧', desc: 'Shiny candy-coated tiles.' },
  glow:   { name: 'Glow',   price: 300, icon: '✨', desc: 'Tiles that radiate light.' },
  gem:    { name: 'Gem',    price: 450, icon: '💎', desc: 'Cut-crystal tiles.' },
  gold:   { name: 'Gold',   price: 900, icon: '🏅', desc: 'Shimmering solid-gold greens.' },
};
const TITLES = ['Rookie', 'Word Nerd', 'Vowel Voyager', 'Consonant Captain', 'Puzzle Prodigy', 'Letter Lord', 'Wordsmith', 'Lexicon Legend', 'Grandmaster of Words', 'The Dictionary'];

const ACH = [
  { id: 'first',    i: '🎉', n: 'First Win',       d: 'Win your first game.',               r: 25,  t: s => s.totalWins >= 1 },
  { id: 'ten',      i: '🔟', n: 'Getting Good',    d: 'Win 10 games.',                      r: 75,  t: s => s.totalWins >= 10 },
  { id: 'fifty',    i: '🏅', n: 'Half Century',    d: 'Win 50 games.',                      r: 200, t: s => s.totalWins >= 50 },
  { id: 'hundred',  i: '💯', n: 'Centurion',       d: 'Win 100 games.',                     r: 500, t: s => s.totalWins >= 100 },
  { id: 'streak3',  i: '🔥', n: 'Hat Trick',       d: 'Win 3 in a row.',                    r: 40,  t: s => s.bestStreak >= 3 },
  { id: 'streak7',  i: '🌶️', n: 'Week Warrior',    d: 'Win 7 in a row.',                    r: 120, t: s => s.bestStreak >= 7 },
  { id: 'streak30', i: '☄️', n: 'Unstoppable',     d: 'Win 30 in a row.',                   r: 600, t: s => s.bestStreak >= 30 },
  { id: 'two',      i: '🎯', n: 'Sharpshooter',    d: 'Solve in 2 guesses.',                r: 100, t: (s, g) => g && g.won && g.guesses.length === 2 },
  { id: 'one',      i: '🦄', n: 'Hole in One',     d: 'Solve on your very first guess.',    r: 500, t: (s, g) => g && g.won && g.guesses.length === 1 },
  { id: 'clutch',   i: '😅', n: 'Clutch',          d: 'Win on your final guess.',           r: 40,  t: (s, g) => g && g.won && g.guesses.length === g.max },
  { id: 'poly',     i: '🌈', n: 'Polyglot',        d: 'Win with every word length (4–8).',  r: 250, t: s => LENGTHS.every(n => s.wonLens.includes(n)) },
  { id: 'eight',    i: '🐙', n: 'Eight Arms',      d: 'Win an 8-letter game.',              r: 80,  t: (s, g) => g && g.won && g.len === 8 },
  { id: 'purist',   i: '🧘', n: 'Purist',          d: 'Win 10 games without hints.',        r: 150, t: s => s.noHintWins >= 10 },
  { id: 'hardcore', i: '💀', n: 'Hardcore',        d: 'Win a game on Expert.',              r: 150, t: (s, g) => g && g.won && g.diff === 'expert' },
  { id: 'daily7',   i: '📅', n: 'Daily Devotee',   d: 'Win 7 Daily puzzles.',               r: 150, t: s => s.dailyWins >= 7 },
  { id: 'score10k', i: '💰', n: 'High Roller',     d: 'Reach 10,000 total points.',         r: 300, t: s => s.totalScore >= 10000 },
  { id: 'score100k',i: '👑', n: 'Wordy Royalty',   d: 'Reach 100,000 total points.',        r: 1500,t: s => s.totalScore >= 100000 },
  { id: 'collector',i: '🎨', n: 'Collector',       d: 'Own 8 themes.',                      r: 200, t: s => s.unlocked.themes.length >= 8 },
  { id: 'legend',   i: '🌟', n: 'Lucky Star',      d: 'Open a Legendary prize.',            r: 100, t: s => s.legendaries >= 1 },
  { id: 'level10',  i: '🚀', n: 'Liftoff',         d: 'Reach level 10.',                    r: 400, t: s => levelOf(s.xp).level >= 10 },
];

/* ---------------- Save / load ---------------- */
function defaults() {
  return {
    v: 1,
    settings: { length: 5, mode: 'daily', difficulty: 'normal', hardMode: false, theme: 'aurora', shape: 'rounded', skin: 'flat',
      colorblind: false, largeText: false, motion: true, sound: true, volume: 70, winSound: true, keySounds: true, haptics: true,
      chests: true, chestFreq: 'every', confetti: true, trophyAlerts: true, showHints: true },
    coins: 50, hintTokens: 3, xp: 0, totalScore: 0, bestGame: 0,
    totalPlayed: 0, totalWins: 0, streak: 0, bestStreak: 0, noHintWins: 0, dailyWins: 0, legendaries: 0, winsSinceChest: 0,
    wonLens: [], stats: {}, history: [], achievements: {},
    unlocked: { themes: ['aurora', 'daylight', 'ocean', 'classic'], skins: ['flat'], titles: ['Rookie'] },
    title: 'Rookie', games: {}, recent: [], seenHelp: false,
  };
}
let S;
function load() {
  const d = defaults();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) { const p = JSON.parse(raw); S = Object.assign(d, p); S.settings = Object.assign(defaults().settings, p.settings || {}); S.unlocked = Object.assign(defaults().unlocked, p.unlocked || {}); }
    else S = d;
  } catch (e) { S = d; }
  // tidy old daily games
  const today = dateKey();
  for (const k of Object.keys(S.games)) if (k.startsWith('daily|') && !k.includes(today)) delete S.games[k];
}
let saveWarned = false;
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }
  catch (e) { if (!saveWarned) { saveWarned = true; toast('Your browser is blocking storage — progress may not be saved.'); } }
}
function lenStats(n) { return S.stats[n] || (S.stats[n] = { played: 0, won: 0, streak: 0, maxStreak: 0, dist: Array(9).fill(0) }); }

/* ---------------- Level ---------------- */
function levelOf(xp) { const level = Math.floor(Math.sqrt(xp / 120)) + 1; const cur = (level - 1) ** 2 * 120, next = level ** 2 * 120; return { level, pct: Math.round((xp - cur) / (next - cur) * 100), toNext: next - xp }; }

/* ---------------- Sound + haptics ---------------- */
let actx, master;
function audio() {
  if (!S.settings.sound) return null;
  try {
    if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); master = actx.createGain(); master.connect(actx.destination); }
    if (actx.state === 'suspended') actx.resume();
    master.gain.value = (S.settings.volume ?? 70) / 100;
    return actx;
  } catch (e) { return null; }
}
function tone(freq, dur = 0.08, type = 'sine', vol = 0.07, delay = 0) {
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
// short burst of filtered noise, like a party popper
function pop(delay = 0, vol = 0.25) {
  const ac = audio(); if (!ac) return;
  const len = Math.floor(ac.sampleRate * 0.25), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + delay;
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = 1800 + Math.random() * 1200; f.Q.value = 0.8;
  g.gain.setValueAtTime(vol, t);
  src.connect(f).connect(g).connect(master); src.start(t);
}
// victory fanfare: poppers, rising trumpet line, big chord and sparkles
function celebrate(big = false) {
  if (!S.settings.winSound) return;
  pop(0); pop(0.09, 0.2); if (big) pop(0.2, 0.2);
  const line = [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36], [784, 0.52], [1047, 0.64]];
  for (const [f, t] of line) { tone(f, 0.22, 'triangle', 0.09, 0.15 + t); tone(f / 2, 0.22, 'square', 0.025, 0.15 + t); }
  [523, 659, 784, 1047, 1319].forEach(f => { tone(f, 1.3, 'triangle', 0.05, 0.95); tone(f * 1.005, 1.3, 'sine', 0.03, 0.95); });
  tone(131, 1.2, 'sawtooth', 0.025, 0.95);
  const sparkles = big ? 18 : 11;
  for (let i = 0; i < sparkles; i++) tone(1800 + Math.random() * 2200, 0.12, 'sine', 0.035, 1.0 + i * 0.08 + Math.random() * 0.04);
}
const sfx = {
  key: () => S.settings.keySounds && tone(520, 0.04, 'triangle', 0.035),
  del: () => S.settings.keySounds && tone(300, 0.05, 'triangle', 0.03),
  flip: i => tone(380 + i * 40, 0.09, 'sine', 0.05),
  bad: () => { tone(180, 0.15, 'sawtooth', 0.03); },
  win: big => celebrate(big),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'sine', 0.06, i * 0.15)),
  coin: () => { tone(988, 0.08, 'square', 0.03); tone(1319, 0.2, 'square', 0.03, 0.08); },
  chest: () => [440, 554, 659, 880, 1109].forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, i * 0.07)),
};
const buzz = ms => { if (S.settings.haptics && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} };

/* ---------------- Game state ---------------- */
let G = null;          // current game
let typed = '';        // letters typed in current row
let busy = false;      // animating

function gameKey(mode, n) { return mode === 'daily' ? `daily|${dateKey()}|${n}` : `endless|${n}`; }
function newGame(mode, n) {
  const diff = S.settings.difficulty, D = DIFFS[diff];
  let answer;
  if (mode === 'daily') answer = dailyAnswer(n, dayNumber());
  else {
    const pool = lists(n).answers; let tries = 0;
    do { answer = pick(pool); } while (S.recent.includes(answer) && ++tries < 40);
    S.recent.push(answer); if (S.recent.length > 150) S.recent.shift();
  }
  return { mode, len: n, answer, guesses: [], max: baseGuesses(n) + D.extra, diff, hard: D.hard || S.settings.hardMode,
    status: 'play', hintsUsed: 0, revealed: {}, cleared: [], day: dayNumber(), result: null };
}
function loadCurrent() {
  const { mode, length } = S.settings, k = gameKey(mode, length);
  let g = S.games[k];
  // apply new difficulty to an untouched game
  if (g && g.status === 'play' && g.guesses.length === 0 && g.hintsUsed === 0 &&
      (g.diff !== S.settings.difficulty || g.hard !== (DIFFS[S.settings.difficulty].hard || S.settings.hardMode))) g = null;
  if (!g) { g = newGame(mode, length); S.games[k] = g; save(); }
  G = g; typed = '';
  renderAll();
  if (G.status !== 'play') setTimeout(() => openResult(false), 350);
}

/* ---------------- Evaluation ---------------- */
function evaluate(guess, ans) {
  const n = ans.length, res = Array(n).fill('absent'), cnt = {};
  for (let i = 0; i < n; i++) { if (guess[i] === ans[i]) res[i] = 'correct'; else cnt[ans[i]] = (cnt[ans[i]] || 0) + 1; }
  for (let i = 0; i < n; i++) if (res[i] !== 'correct' && cnt[guess[i]] > 0) { res[i] = 'present'; cnt[guess[i]]--; }
  return res;
}
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
function hardViolation(g) {
  for (const prev of G.guesses) {
    const r = evaluate(prev, G.answer);
    for (let i = 0; i < prev.length; i++) if (r[i] === 'correct' && g[i] !== prev[i]) return `${ord(i + 1)} letter must be ${prev[i].toUpperCase()}`;
    const need = {}; r.forEach((s, i) => { if (s !== 'absent') need[prev[i]] = (need[prev[i]] || 0) + 1; });
    for (const l in need) if ([...g].filter(c => c === l).length < need[l]) return `Guess must contain ${l.toUpperCase()}`;
  }
  return null;
}
function keyStates() {
  const st = {}, rank = { absent: 1, present: 2, correct: 3 };
  for (const g of G.guesses) evaluate(g, G.answer).forEach((s, i) => { if (!st[g[i]] || rank[s] > rank[st[g[i]]]) st[g[i]] = s; });
  for (const l of G.cleared) if (!st[l]) st[l] = 'absent';
  return st;
}

/* ---------------- Rendering ---------------- */
const boardEl = $('#board'), kbEl = $('#keyboard');
function sizeBoard() {
  const wrap = $('#board-wrap'); if (!G) return;
  const gap = G.len >= 7 ? 5 : 7;
  const w = (wrap.clientWidth - gap * (G.len - 1)) / G.len;
  const h = (wrap.clientHeight - 12 - gap * (G.max - 1)) / G.max;
  const t = Math.max(26, Math.min(64, w, h));
  document.body.style.setProperty('--tile', t.toFixed(1) + 'px');
  document.body.style.setProperty('--gap', gap + 'px');
}
function renderBoard() {
  boardEl.innerHTML = '';
  const cur = G.status === 'play' ? G.guesses.length : -1;
  for (let r = 0; r < G.max; r++) {
    const row = document.createElement('div'); row.className = 'row' + (r === cur ? ' current' : '');
    row.style.gridTemplateColumns = `repeat(${G.len}, var(--tile))`;
    const g = G.guesses[r], res = g ? evaluate(g, G.answer) : null;
    for (let c = 0; c < G.len; c++) {
      const t = document.createElement('div'); t.className = 'tile';
      if (g) { t.textContent = g[c]; t.classList.add(res[c]); }
      else if (r === cur) {
        if (typed[c]) { t.textContent = typed[c]; t.classList.add('filled'); }
        else if (G.revealed[c]) { t.innerHTML = `<span class="ghost">${G.revealed[c]}</span>`; }
      }
      row.appendChild(t);
    }
    boardEl.appendChild(row);
  }
  sizeBoard();
}
function updateCurrentRow() {
  const row = boardEl.children[G.guesses.length]; if (!row) return;
  [...row.children].forEach((t, c) => {
    if (typed[c]) { if (t.textContent !== typed[c] || !t.classList.contains('filled')) { t.textContent = typed[c]; t.className = 'tile filled'; } }
    else { t.className = 'tile'; t.innerHTML = G.revealed[c] ? `<span class="ghost">${G.revealed[c]}</span>` : ''; }
  });
}
const BKSP = '<svg viewBox="0 0 24 24"><path d="M21 5H8.5L3 12l5.5 7H21z"/><path d="M11.5 9.5l5 5M16.5 9.5l-5 5"/></svg>';
function renderKeyboard() {
  const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], st = keyStates();
  kbEl.innerHTML = rows.map((r, i) => `<div class="kb-row">${i === 1 ? '<div class="kb-spacer"></div>' : ''}${i === 2 ? '<button class="key wide" data-k="enter">Enter</button>' : ''}${[...r].map(k => `<button class="key ${st[k] || ''}" data-k="${k}">${k}</button>`).join('')}${i === 2 ? `<button class="key wide" data-k="back" aria-label="Delete">${BKSP}</button>` : ''}${i === 1 ? '<div class="kb-spacer"></div>' : ''}</div>`).join('');
}
function renderHUD() {
  $('#coins').textContent = S.coins.toLocaleString();
  $('#hints').textContent = S.hintTokens;
  $('#level').textContent = levelOf(S.xp).level;
  document.querySelectorAll('#mode-seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === S.settings.mode));
  $('#len-pills').innerHTML = LENGTHS.map(n => `<button data-len="${n}" class="${n === S.settings.length ? 'on' : ''}" aria-label="${n} letters">${n}</button>`).join('');
  const D = DIFFS[G.diff];
  const daily = G.mode === 'daily' ? `Wordy #${G.day + 1}` : 'Endless';
  $('#subline').innerHTML = `${daily} · <span class="badge">${D.name}${G.hard && !D.hard ? ' + Hard rules' : ''}</span> · ${G.max} guesses · 🔥 ${S.streak}`;
  const allowHints = DIFFS[G.diff].hints && S.settings.showHints && G.status === 'play';
  $('#hintbar').hidden = !allowHints;
  const remain = G.len - Object.keys(G.revealed).length - correctPositions().size;
  $('#hint-reveal').disabled = S.hintTokens < 1 || remain <= 0;
  $('#hint-clear').disabled = S.hintTokens < 1 || unusedWrongLetters().length === 0;
  $('#hint-reveal').innerHTML = `<span>💡</span> Reveal a letter <b>(${S.hintTokens})</b>`;
  $('#hint-clear').innerHTML = `<span>🧹</span> Clear 3 keys`;
}
function applyLook() {
  const s = S.settings, b = document.body;
  b.dataset.theme = s.theme;
  b.classList.toggle('cb', s.colorblind);
  b.classList.toggle('large', s.largeText);
  b.classList.toggle('nomotion', !s.motion);
  b.classList.remove('shape-rounded', 'shape-square', 'shape-circle'); b.classList.add('shape-' + s.shape);
  Object.keys(SKINS).forEach(k => b.classList.remove('skin-' + k)); b.classList.add('skin-' + s.skin);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = getComputedStyle(b).getPropertyValue('--bg1').trim() || '#1a1033';
}
function renderAll() { applyLook(); renderBoard(); renderKeyboard(); renderHUD(); }

/* ---------------- Toasts ---------------- */
function toast(msg, ms = 1600, cls = '') {
  const t = document.createElement('div'); t.className = 'toast ' + cls; t.innerHTML = msg;
  (cls.includes('trophy') ? $('#toasts-b') : $('#toasts')).appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
}
function bump(id) { const e = $(id); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }

/* ---------------- Input ---------------- */
function press(k) {
  if (busy || !G || G.status !== 'play' || !$('#modal-back').hidden) return;
  if (k === 'enter') return submit();
  if (k === 'back') { if (typed.length) { typed = typed.slice(0, -1); sfx.del(); updateCurrentRow(); } return; }
  if (/^[a-z]$/.test(k) && typed.length < G.len) { typed += k; sfx.key(); buzz(8); updateCurrentRow(); }
}
function shakeRow(msg) {
  const row = boardEl.children[G.guesses.length];
  if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); }
  toast(msg); sfx.bad(); buzz([30, 40, 30]);
}
function submit() {
  if (typed.length < G.len) return shakeRow('Not enough letters');
  if (!lists(G.len).valid.has(typed)) return shakeRow('Not in word list');
  if (G.hard) { const v = hardViolation(typed); if (v) return shakeRow(v); }
  const guess = typed; typed = '';
  G.guesses.push(guess);
  const won = guess === G.answer, lost = !won && G.guesses.length >= G.max;
  if (won || lost) G.status = won ? 'won' : 'lost';
  save();
  revealRow(G.guesses.length - 1, () => {
    renderKeyboard();
    if (won || lost) finishGame(won);
    else { renderBoard(); renderHUD(); }
  });
}
function revealRow(r, done) {
  busy = true;
  const row = boardEl.children[r], g = G.guesses[r], res = evaluate(g, G.answer), step = S.settings.motion ? 280 : 0;
  row.classList.remove('current');
  [...row.children].forEach((t, i) => {
    t.textContent = g[i];
    setTimeout(() => {
      if (S.settings.motion) t.classList.add('flip');
      setTimeout(() => { t.className = 'tile ' + res[i] + (S.settings.motion ? ' flip' : ''); sfx.flip(i); }, step ? 250 : 0);
    }, i * step);
  });
  setTimeout(() => { busy = false; done(); }, G.len * step + (step ? 300 : 0));
}

/* ---------------- Hints ---------------- */
function correctPositions() {
  const set = new Set();
  for (const g of G.guesses) evaluate(g, G.answer).forEach((s, i) => { if (s === 'correct') set.add(i); });
  return set;
}
function unusedWrongLetters() {
  const st = keyStates();
  return [...'abcdefghijklmnopqrstuvwxyz'].filter(l => !G.answer.includes(l) && !st[l]);
}
function useHint(kind) {
  if (busy || G.status !== 'play' || S.hintTokens < 1) return;
  if (kind === 'reveal') {
    const known = correctPositions();
    const open = [...Array(G.len).keys()].filter(i => !known.has(i) && !G.revealed[i]);
    if (!open.length) return toast('Nothing left to reveal!');
    const i = pick(open); G.revealed[i] = G.answer[i];
    toast(`${ord(i + 1)} letter is <b>${G.answer[i].toUpperCase()}</b>`, 2000);
  } else {
    const pool = unusedWrongLetters(); if (!pool.length) return;
    const chosen = []; while (chosen.length < 3 && pool.length) chosen.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    G.cleared.push(...chosen);
    toast(`Removed ${chosen.map(c => c.toUpperCase()).join(', ')}`);
  }
  S.hintTokens--; G.hintsUsed++; save(); sfx.coin(); bump('#chip-hints');
  renderBoard(); renderKeyboard(); renderHUD();
  if (typed) updateCurrentRow();
}

/* ---------------- Scoring + finishing ---------------- */
function scoreGame() {
  const D = DIFFS[G.diff], used = G.guesses.length, lines = [];
  const base = G.len * 20; lines.push(['Word (' + G.len + ' letters)', base]);
  const speed = Math.round((G.max - used + 1) * 30 * (G.len / 5)); lines.push([`Speed (${used}/${G.max})`, speed]);
  let s = base + speed;
  const mults = [];
  if (D.mult !== 1) mults.push([D.name + ' difficulty', D.mult]);
  if (G.hard && !D.hard) mults.push(['Hard rules', 1.25]);
  if (G.mode === 'daily') mults.push(['Daily puzzle', 1.5]);
  if (G.hintsUsed === 0) mults.push(['No hints', 1.2]);
  else mults.push([`${G.hintsUsed} hint${G.hintsUsed > 1 ? 's' : ''} used`, Math.max(0.5, 1 - 0.15 * G.hintsUsed)]);
  for (const [, m] of mults) s *= m;
  s = Math.round(s);
  const streakBonus = Math.min(S.streak, 30) * 10;
  if (streakBonus) { s += streakBonus; }
  return { total: s, lines, mults, streakBonus };
}
function finishGame(won) {
  const st = lenStats(G.len);
  st.played++; S.totalPlayed++;
  let res = { won, score: 0, coins: 0, xp: 0, breakdown: null, chest: false, levelUp: null };
  const lvBefore = levelOf(S.xp).level;
  if (won) {
    st.won++; st.streak++; st.maxStreak = Math.max(st.maxStreak, st.streak); st.dist[G.guesses.length]++;
    S.totalWins++; S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak);
    if (!S.wonLens.includes(G.len)) S.wonLens.push(G.len);
    if (G.hintsUsed === 0) S.noHintWins++;
    if (G.mode === 'daily') S.dailyWins++;
    const sc = scoreGame();
    res.score = sc.total; res.breakdown = sc; res.coins = Math.max(5, Math.round(sc.total / 8)); res.xp = sc.total;
    S.totalScore += sc.total; S.bestGame = Math.max(S.bestGame, sc.total); S.coins += res.coins; S.xp += sc.total;
    S.winsSinceChest++;
    const f = S.settings.chestFreq;
    if (S.settings.chests && (f === 'every' || (f === 'third' && S.winsSinceChest >= 3) || (f === 'daily' && G.mode === 'daily'))) { res.chest = true; S.winsSinceChest = 0; }
  } else {
    st.streak = 0; S.streak = 0; res.xp = 10; S.xp += 10;
  }
  const lvAfter = levelOf(S.xp).level;
  if (lvAfter > lvBefore) {
    const reward = 50 * lvAfter; S.coins += reward; S.hintTokens += 1;
    res.levelUp = { level: lvAfter, reward };
    const tIdx = Math.min(TITLES.length - 1, Math.floor((lvAfter - 1) / 3));
    if (!S.unlocked.titles.includes(TITLES[tIdx])) { S.unlocked.titles.push(TITLES[tIdx]); res.newTitle = TITLES[tIdx]; }
  }
  G.result = res;
  S.history.unshift({ w: G.answer, won, n: G.guesses.length, len: G.len, sc: res.score, d: dateKey(), m: G.mode });
  if (S.history.length > 40) S.history.pop();
  save();

  if (won) {
    sfx.win(G.guesses.length <= 2); buzz([20, 60, 20, 60, 40]);
    const row = boardEl.children[G.guesses.length - 1];
    if (row && S.settings.motion) [...row.children].forEach((t, i) => setTimeout(() => { t.classList.remove('flip'); void t.offsetWidth; t.classList.add('win'); }, i * 90));
    const msgs = ['Genius!', 'Magnificent!', 'Impressive!', 'Splendid!', 'Great!', 'Phew!', 'Clutch!', 'Made it!'];
    toast(msgs[Math.min(G.guesses.length - 1, msgs.length - 1)], 1800);
    if (S.settings.confetti) confetti(G.guesses.length <= 2 ? 260 : 150);
  } else { sfx.lose(); toast(`The word was <b>${G.answer.toUpperCase()}</b>`, 2600); }

  renderHUD();
  setTimeout(() => {
    checkAchievements(G);
    if (res.levelUp) { toast(`⭐ Level ${res.levelUp.level}! +${res.levelUp.reward} 🪙 +1 💡${res.newTitle ? `<br><small>New title: ${res.newTitle}</small>` : ''}`, 3200, 'trophy'); sfx.coin(); }
    renderHUD();
  }, G.len * 90 + 500);
  setTimeout(() => openResult(true), won ? 2000 : 2400);
}
function checkAchievements(g) {
  for (const a of ACH) {
    if (S.achievements[a.id]) continue;
    let ok = false; try { ok = a.t(S, g ? { ...g, won: g.status === 'won' } : null); } catch (e) {}
    if (ok) {
      S.achievements[a.id] = Date.now(); S.coins += a.r;
      if (S.settings.trophyAlerts) { toast(`<span class="ti">${a.i}</span><span>Trophy: ${a.n}<small>+${a.r} 🪙 · ${a.d}</small></span>`, 3200, 'trophy'); sfx.coin(); }
      bump('#chip-coins');
    }
  }
  save(); renderHUD();
}

/* ---------------- Prize chest ---------------- */
function rollPrize(g) {
  const luck = g && g.status === 'won' ? (g.max - g.guesses.length) / g.max : 0;
  const r = Math.pow(Math.random(), 1 + luck * 0.8);
  const rarity = r < 0.015 ? 'legendary' : r < 0.12 ? 'epic' : r < 0.4 ? 'rare' : 'common';
  const lockedThemes = Object.keys(THEMES).filter(t => !S.unlocked.themes.includes(t));
  const lockedSkins = Object.keys(SKINS).filter(t => !S.unlocked.skins.includes(t) && t !== 'gold');
  const lockedTitles = TITLES.filter(t => !S.unlocked.titles.includes(t));
  let p;
  if (rarity === 'common') {
    p = Math.random() < 0.7 ? { i: '🪙', n: `${rint(15, 40)} Coins`, coins: 0 } : { i: '💡', n: '1 Hint Token', hints: 1 };
    if (p.i === '🪙') p.coins = parseInt(p.n);
  } else if (rarity === 'rare') {
    const opts = [() => { const c = rint(60, 130); return { i: '💰', n: `${c} Coins`, coins: c }; }, () => ({ i: '💡', n: '3 Hint Tokens', hints: 3 })];
    if (lockedTitles.length) opts.push(() => { const t = lockedTitles[0]; return { i: '🏷️', n: `Title: “${t}”`, title: t }; });
    p = pick(opts)();
  } else if (rarity === 'epic') {
    if (lockedThemes.length && Math.random() < 0.6) { const t = pick(lockedThemes); p = { i: '🎨', n: `${THEMES[t].name} Theme`, theme: t }; }
    else if (lockedSkins.length) { const k = pick(lockedSkins); p = { i: SKINS[k].icon, n: `${SKINS[k].name} Tiles`, skin: k }; }
    else p = { i: '💎', n: '300 Coins + 3 Hints', coins: 300, hints: 3 };
  } else {
    S.legendaries++;
    if (!S.unlocked.skins.includes('gold')) p = { i: '🏆', n: 'Gold Tiles + 250 Coins', skin: 'gold', coins: 250 };
    else p = { i: '👑', n: '750 Coins + 5 Hints', coins: 750, hints: 5 };
  }
  p.rarity = rarity;
  if (p.coins) S.coins += p.coins;
  if (p.hints) S.hintTokens += p.hints;
  if (p.theme) S.unlocked.themes.push(p.theme);
  if (p.skin && !S.unlocked.skins.includes(p.skin)) S.unlocked.skins.push(p.skin);
  if (p.title) S.unlocked.titles.push(p.title);
  save();
  return p;
}
function openChest(g, after) {
  modal('🎁 Prize Chest', `
    <p class="center muted small">Tap the chest to open it! Fewer guesses = better luck.</p>
    <div class="chest-stage" id="chest-stage"><div class="rays"></div><button class="chest" id="chest" aria-label="Open chest">🎁</button></div>
    <div class="btn-row" id="chest-after" hidden></div>`);
  const btn = $('#chest');
  btn.onclick = () => {
    btn.onclick = null; sfx.chest(); buzz([30, 30, 60]);
    btn.classList.add('open');
    setTimeout(() => {
      const p = rollPrize(g);
      const colors = { common: '#94a3b8', rare: '#3b82f6', epic: '#a855f7', legendary: '#fbbf24' };
      $('#chest-stage').innerHTML = `<div class="rays" style="--rc:${colors[p.rarity]};opacity:.4"></div><div class="prize"><div class="pi">${p.i}</div><span class="rar r-${p.rarity}">${p.rarity}</span><div class="pn">${p.n}</div></div>`;
      if (p.rarity === 'epic' || p.rarity === 'legendary') { celebrate(p.rarity === 'legendary'); if (S.settings.confetti) confetti(p.rarity === 'legendary' ? 320 : 160); }
      const a = $('#chest-after'); a.hidden = false;
      let extra = '';
      if (p.theme) extra = `<button class="btn ghost" id="use-prize">Use theme now</button>`;
      if (p.skin) extra = `<button class="btn ghost" id="use-prize">Use tiles now</button>`;
      if (p.title) extra = `<button class="btn ghost" id="use-prize">Wear title</button>`;
      a.innerHTML = extra + `<button class="btn" id="chest-ok">Awesome!</button>`;
      const u = $('#use-prize'); if (u) u.onclick = () => { if (p.theme) S.settings.theme = p.theme; if (p.skin) S.settings.skin = p.skin; if (p.title) S.title = p.title; save(); applyLook(); u.disabled = true; u.textContent = 'Equipped ✓'; };
      $('#chest-ok').onclick = () => { closeModal(); after && after(); };
      renderHUD(); bump('#chip-coins'); checkAchievements(null);
    }, S.settings.motion ? 450 : 0);
  };
  if (S.settings.chestAuto) btn.click();
}

/* ---------------- Modal helpers ---------------- */
let onClose = null;
function modal(title, html, closeCb) {
  $('#modal-title').innerHTML = title; $('#modal-body').innerHTML = html;
  $('#modal-back').hidden = false; $('#modal').scrollTop = 0; onClose = closeCb || null;
}
function closeModal() { $('#modal-back').hidden = true; const c = onClose; onClose = null; c && c(); }
$('#modal-x').onclick = closeModal;
$('#modal-back').addEventListener('click', e => { if (e.target.id === 'modal-back') closeModal(); });

function confirmBox(title, text, okLabel, onOk, danger = true) {
  modal(title, `<p class="center">${text}</p><div class="btn-row"><button class="btn ghost" id="cf-no">Cancel</button><button class="btn ${danger ? 'danger' : ''}" id="cf-yes">${okLabel}</button></div>`);
  $('#cf-no').onclick = closeModal; $('#cf-yes').onclick = () => { closeModal(); onOk(); };
}

/* ---------------- Result screen ---------------- */
function tilesFor(word, cls = 'correct') { return `<div class="result-word">${[...word].map(c => `<div class="tile ${cls}">${c}</div>`).join('')}</div>`; }
function nextDailyIn() { const n = new Date(); const t = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n; const h = Math.floor(t / 36e5), m = Math.floor(t % 36e5 / 6e4), s = Math.floor(t % 6e4 / 1e3); return [h, m, s].map(x => String(x).padStart(2, '0')).join(':'); }
let cdTimer;
function openResult(fresh) {
  const g = G, r = g.result || { won: g.status === 'won' }, won = g.status === 'won';
  const b = r.breakdown;
  const bd = b ? `<div class="breakdown">${b.lines.map(([k, v]) => `<div><span>${k}</span><span>+${v}</span></div>`).join('')}${b.mults.map(([k, m]) => `<div><span>${k}</span><span>×${m}</span></div>`).join('')}${b.streakBonus ? `<div><span>Streak bonus</span><span>+${b.streakBonus}</span></div>` : ''}<div><span>Coins earned</span><span>+${r.coins} 🪙</span></div></div>` : '';
  const html = `
    <p class="center muted small" style="margin-top:-6px">${g.mode === 'daily' ? 'Wordy #' + (g.day + 1) + ' · ' : ''}${DIFFS[g.diff].name} · ${g.len} letters</p>
    ${tilesFor(g.answer, won ? 'correct' : 'absent')}
    <p class="center small"><a href="https://www.merriam-webster.com/dictionary/${g.answer}" target="_blank" rel="noopener" style="color:var(--accent);font-weight:800">What does ${g.answer.toUpperCase()} mean? ↗</a></p>
    ${won ? `<div class="score-big">+${(r.score || 0).toLocaleString()}</div><p class="center muted small" style="margin:4px 0 0">points · solved in ${g.guesses.length}/${g.max}</p>` : `<p class="center" style="font-weight:800">So close! Your streak resets — come back stronger.</p>`}
    ${bd}
    ${r.chest && !r.chestOpened ? `<div class="btn-row"><button class="btn gold" id="r-chest">🎁 Open your prize chest</button></div>` : ''}
    <div class="btn-row">
      <button class="btn ghost" id="r-share">📤 Share</button>
      ${g.mode === 'endless' ? `<button class="btn" id="r-next">Next word ➜</button>` : `<button class="btn" id="r-endless">Play Endless ➜</button>`}
    </div>
    ${g.mode === 'daily' ? `<h3 class="center">Next Daily in</h3><div class="countdown" id="cd">${nextDailyIn()}</div>` : ''}
    <div class="btn-row"><button class="btn ghost" id="r-stats">📊 Statistics</button></div>`;
  modal(won ? '🎉 You got it!' : '😢 Out of guesses', html, () => clearInterval(cdTimer));
  clearInterval(cdTimer); if (g.mode === 'daily') cdTimer = setInterval(() => { const e = $('#cd'); if (e) e.textContent = nextDailyIn(); else clearInterval(cdTimer); }, 1000);
  const c = $('#r-chest'); if (c) c.onclick = () => { r.chestOpened = true; save(); openChest(g, () => openResult(false)); };
  $('#r-share').onclick = () => share(g);
  const n = $('#r-next'); if (n) n.onclick = () => { closeModal(); S.games[gameKey('endless', g.len)] = newGame('endless', g.len); save(); loadCurrent(); };
  const e = $('#r-endless'); if (e) e.onclick = () => { closeModal(); S.settings.mode = 'endless'; save(); loadCurrent(); };
  $('#r-stats').onclick = () => openStats();
  if (fresh && r.chest && S.settings.chestAuto) c && c.click();
}
function share(g) {
  const map = { correct: S.settings.colorblind ? '🟧' : '🟩', present: S.settings.colorblind ? '🟦' : '🟨', absent: '⬛' };
  const grid = g.guesses.map(w => evaluate(w, g.answer).map(s => map[s]).join('')).join('\n');
  const head = `Wordy ${g.mode === 'daily' ? '#' + (g.day + 1) : 'Endless'} (${g.len} letters, ${DIFFS[g.diff].name}) ${g.status === 'won' ? g.guesses.length : 'X'}/${g.max}`;
  const text = `${head}\n\n${grid}${g.result && g.result.score ? `\n\n${g.result.score} pts 🔥${S.streak}` : ''}`;
  if (navigator.share && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) navigator.share({ text }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Copied results to clipboard'), () => toast('Could not copy'));
  else toast('Sharing not supported here');
}

/* ---------------- Stats ---------------- */
function openStats(tab = 'all') {
  const lv = levelOf(S.xp);
  const agg = tab === 'all'
    ? LENGTHS.reduce((a, n) => { const s = S.stats[n]; if (s) { a.played += s.played; a.won += s.won; s.dist.forEach((v, i) => a.dist[i] += v); } return a; }, { played: 0, won: 0, dist: Array(9).fill(0) })
    : lenStats(+tab);
  const cur = tab === 'all' ? S.streak : agg.streak, best = tab === 'all' ? S.bestStreak : agg.maxStreak;
  const maxD = Math.max(1, ...agg.dist);
  const rowsN = tab === 'all' ? 8 : baseGuesses(+tab) + 1;
  const hl = G.status === 'won' && (tab === 'all' || +tab === G.len) ? G.guesses.length : -1;
  const html = `
    <div class="profile">
      <div class="ring" style="--p:${lv.pct}"><div><span>${lv.level}<small>LEVEL</small></span></div></div>
      <div><div class="ptitle">${S.title}</div><div class="pmeta">${S.totalScore.toLocaleString()} total points · ${lv.toNext.toLocaleString()} XP to level ${lv.level + 1}</div>
      <div class="pmeta">🪙 ${S.coins.toLocaleString()} · 💡 ${S.hintTokens} · 🏆 ${Object.keys(S.achievements).length}/${ACH.length} · Best game ${S.bestGame.toLocaleString()}</div></div>
    </div>
    <h3>Statistics</h3>
    <div class="tabs" id="st-tabs">${['all', ...LENGTHS].map(t => `<button data-t="${t}" class="${String(t) === String(tab) ? 'on' : ''}">${t === 'all' ? 'All' : t + ' letters'}</button>`).join('')}</div>
    <div class="statgrid">
      <div class="stat"><b>${agg.played}</b><span>Played</span></div>
      <div class="stat"><b>${agg.played ? Math.round(agg.won / agg.played * 100) : 0}</b><span>Win %</span></div>
      <div class="stat"><b>${cur}</b><span>Streak</span></div>
      <div class="stat"><b>${best}</b><span>Best streak</span></div>
    </div>
    <h3>Guess distribution</h3>
    <div class="dist">${Array.from({ length: rowsN }, (_, i) => i + 1).map(i => `<div class="dist-row"><span class="n">${i}</span><div class="dist-bar ${i === hl ? 'hl' : ''}" style="width:${Math.max(7, agg.dist[i] / maxD * 100)}%">${agg.dist[i]}</div></div>`).join('')}</div>
    ${S.history.length ? `<h3>Recent words</h3><div class="hist">${S.history.slice(0, 24).map(h => `<span class="${h.won ? 'w' : 'l'}" title="${h.won ? h.n + ' guesses · ' + h.sc + ' pts' : 'missed'}">${h.w}</span>`).join('')}</div>` : ''}
    ${S.unlocked.titles.length > 1 ? `<h3>Your title</h3><div class="minis" style="justify-content:flex-start" id="titles">${S.unlocked.titles.map(t => `<button class="${t === S.title ? 'on' : ''}" data-t="${t}">${t}</button>`).join('')}</div>` : ''}`;
  modal('📊 Your Stats', html);
  $('#st-tabs').onclick = e => { const b = e.target.closest('button'); if (b) openStats(b.dataset.t); };
  const tt = $('#titles'); if (tt) tt.onclick = e => { const b = e.target.closest('button'); if (b) { S.title = b.dataset.t; save(); openStats(tab); } };
}

/* ---------------- Trophies ---------------- */
function openTrophies() {
  const got = Object.keys(S.achievements).length;
  modal('🏆 Trophy Case', `
    <p class="center muted small">${got} of ${ACH.length} trophies unlocked. Each one pays out coins!</p>
    <div class="grid">${ACH.map(a => { const has = S.achievements[a.id]; return `<div class="card ${has ? 'got' : 'locked'}"><div class="ci">${has ? a.i : '🔒'}</div><div class="cn">${a.n}</div><div class="cd">${a.d}</div><div class="reward">${has ? 'Unlocked ' + new Date(has).toLocaleDateString() : '+' + a.r + ' 🪙'}</div></div>`; }).join('')}</div>`);
}

/* ---------------- Shop ---------------- */
function swatch(t) { const c = THEMES[t].c; return `<div class="swatch" style="background:${c[0]}"><i style="background:${c[1]}"></i><i style="background:${c[2]}"></i><i style="background:${c[3]}"></i></div>`; }
function openShop() {
  const hintPacks = [{ id: 'h1', n: '1 Hint', i: '💡', q: 1, p: 25 }, { id: 'h5', n: '5 Hints', i: '💡💡', q: 5, p: 100 }, { id: 'h15', n: '15 Hints', i: '🧠', q: 15, p: 250 }];
  const html = `
    <p class="center"><span class="chip"><i>🪙</i><b>${S.coins.toLocaleString()}</b></span> <span class="chip"><i>💡</i><b>${S.hintTokens}</b></span></p>
    <p class="center muted small">Earn coins by winning, opening prize chests and unlocking trophies.</p>
    <h3>Hint tokens</h3>
    <div class="grid">${hintPacks.map(h => `<div class="card"><div class="ci">${h.i}</div><div class="cn">${h.n}</div><button class="btn" data-buy="hint:${h.q}:${h.p}" ${S.coins < h.p ? 'disabled' : ''}>🪙 ${h.p}</button></div>`).join('')}</div>
    <h3>Themes</h3>
    <div class="grid">${Object.keys(THEMES).map(t => { const own = S.unlocked.themes.includes(t), on = S.settings.theme === t; return `<div class="card ${on ? 'got' : ''}">${swatch(t)}<div class="cn">${THEMES[t].name}</div>${own ? `<button class="btn ghost" data-use="theme:${t}" ${on ? 'disabled' : ''}>${on ? 'In use' : 'Use'}</button>` : `<button class="btn" data-buy="theme:${t}:${THEMES[t].price}" ${S.coins < THEMES[t].price ? 'disabled' : ''}>🪙 ${THEMES[t].price}</button>`}</div>`; }).join('')}</div>
    <h3>Tile styles</h3>
    <div class="grid">${Object.keys(SKINS).map(k => { const own = S.unlocked.skins.includes(k), on = S.settings.skin === k, sk = SKINS[k]; return `<div class="card ${on ? 'got' : ''}"><div class="ci">${sk.icon}</div><div class="cn">${sk.name}</div><div class="cd">${sk.desc}</div>${own ? `<button class="btn ghost" data-use="skin:${k}" ${on ? 'disabled' : ''}>${on ? 'In use' : 'Use'}</button>` : `<button class="btn" data-buy="skin:${k}:${sk.price}" ${S.coins < sk.price ? 'disabled' : ''}>🪙 ${sk.price}</button>`}</div>`; }).join('')}</div>`;
  modal('🎁 Prize Shop', html);
  $('#modal-body').onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.buy) {
      const [type, id, price] = b.dataset.buy.split(':'); const p = +price;
      if (S.coins < p) return;
      S.coins -= p;
      if (type === 'hint') { S.hintTokens += +id; toast(`+${id} 💡`); }
      if (type === 'theme') { S.unlocked.themes.push(id); S.settings.theme = id; toast(`${THEMES[id].name} unlocked!`); }
      if (type === 'skin') { S.unlocked.skins.push(id); S.settings.skin = id; toast(`${SKINS[id].name} tiles unlocked!`); }
      sfx.coin(); save(); applyLook(); renderHUD(); checkAchievements(null); openShop();
    } else if (b.dataset.use) {
      const [type, id] = b.dataset.use.split(':');
      if (type === 'theme') S.settings.theme = id; else S.settings.skin = id;
      save(); applyLook(); openShop();
    }
  };
}

/* ---------------- Settings ---------------- */
function sw(id, on, label, sub = '', disabled = false) {
  return `<div class="set-row"><div class="lbl">${label}${sub ? `<small>${sub}</small>` : ''}</div><label class="switch"><input type="checkbox" data-set="${id}" ${on ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span></span></label></div>`;
}
function minis(id, opts, cur, label, sub = '') {
  return `<div class="set-row"><div class="lbl">${label}${sub ? `<small>${sub}</small>` : ''}</div><div class="minis">${opts.map(([v, l]) => `<button data-mini="${id}" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
}
function openSettings() {
  const s = S.settings, forcedHard = DIFFS[s.difficulty].hard;
  const html = `
    <h3>Game &amp; complexity</h3>
    <div class="diffs">${Object.entries(DIFFS).map(([k, d]) => `<button class="diff ${s.difficulty === k ? 'on' : ''}" data-diff="${k}"><b>${d.name}</b><small>${d.desc}</small></button>`).join('')}</div>
    ${minis('length', LENGTHS.map(n => [n, n]), s.length, 'Word length', 'Longer words = more points.')}
    ${sw('hardMode', forcedHard || s.hardMode, 'Hard rules', forcedHard ? 'Always on for this difficulty.' : 'Revealed letters must be used. ×1.25 points.', forcedHard)}
    ${sw('showHints', s.showHints, 'Show hint buttons', 'Spend hint tokens to reveal or rule out letters.')}

    <h3>Look &amp; feel</h3>
    <div class="theme-grid">${Object.keys(THEMES).map(t => { const own = S.unlocked.themes.includes(t); return `<button class="theme-opt ${s.theme === t ? 'on' : ''} ${own ? '' : 'locked'}" data-theme-pick="${t}">${swatch(t)}${THEMES[t].name}${own ? '' : `<span class="lock">🔒</span>`}</button>`; }).join('')}</div>
    ${minis('shape', [['rounded', 'Rounded'], ['square', 'Square'], ['circle', 'Circle']], s.shape, 'Tile shape')}
    <div class="set-row"><div class="lbl">Tile style<small>Unlock more in the shop or from chests.</small></div><div class="minis">${Object.keys(SKINS).map(k => `<button data-mini="skin" data-v="${k}" class="${s.skin === k ? 'on' : ''}" ${S.unlocked.skins.includes(k) ? '' : 'disabled title="Locked"'}>${SKINS[k].icon} ${SKINS[k].name}</button>`).join('')}</div></div>
    ${sw('colorblind', s.colorblind, 'High-contrast colours', 'Orange and blue, for colour-blind players.')}
    ${sw('largeText', s.largeText, 'Larger text')}
    ${sw('motion', s.motion, 'Animations', 'Tile flips, bounces and background motion.')}
    ${sw('haptics', s.haptics, 'Vibration', 'On supported phones.')}

    <h3>Sound</h3>
    ${sw('sound', s.sound, 'Sound', 'Turn all game sounds on or off.')}
    <div class="set-row"><div class="lbl">Volume</div><input type="range" class="vol" min="0" max="100" step="5" value="${s.volume}" data-vol ${s.sound ? '' : 'disabled'}></div>
    ${sw('winSound', s.winSound, 'Celebration sound', 'Fanfare and party poppers when you win.', !s.sound)}
    ${sw('keySounds', s.keySounds, 'Key clicks', 'A soft tap when you type.', !s.sound)}
    <div class="btn-row" style="margin-top:6px"><button class="btn ghost" id="test-win" ${s.sound ? '' : 'disabled'}>🔊 Play the celebration sound</button></div>

    <h3>Prizes</h3>
    ${sw('chests', s.chests, 'Prize chests', 'Win to earn chests with coins, hints, themes and tiles.')}
    ${minis('chestFreq', [['every', 'Every win'], ['third', 'Every 3rd'], ['daily', 'Dailies only']], s.chestFreq, 'Chest frequency')}
    ${sw('chestAuto', s.chestAuto, 'Auto-open chests', 'Skip the tap-to-open moment.')}
    ${sw('trophyAlerts', s.trophyAlerts, 'Trophy pop-ups')}
    ${sw('confetti', s.confetti, 'Celebrations', 'Confetti when you win.')}

    <h3>Scores &amp; data</h3>
    <p class="small muted">Progress is saved in this browser on this device. Use a save code to move it to another device.</p>
    <div class="btn-row"><button class="btn ghost" id="exp">📤 Copy save code</button><button class="btn ghost" id="imp">📥 Load save code</button></div>
    <div class="btn-row"><button class="btn danger" id="reset-scores">Reset scores &amp; stats</button></div>
    <div class="btn-row"><button class="btn ghost" id="reset-all" style="color:#f87171">Erase everything</button></div>
    <p class="small muted center" style="margin-top:16px">Wordy · ${TOTAL_WORDS.toLocaleString()} words · v1.1</p>`;
  modal('⚙️ Settings', html);
  const body = $('#modal-body');
  body.onchange = e => {
    const k = e.target.dataset.set; if (!k) return;
    S.settings[k] = e.target.checked; save(); applyLook();
    if (k === 'hardMode') loadCurrentQuiet(); else renderHUD();
    if (k === 'sound') { const top = $('#modal').scrollTop; openSettings(); $('#modal').scrollTop = top; if (S.settings.sound) sfx.coin(); }
  };
  body.oninput = e => { if (e.target.dataset.vol !== undefined) { S.settings.volume = +e.target.value; save(); } };
  body.onclick = e => {
    if (e.target.id === 'test-win') { celebrate(false); return; }
    const d = e.target.closest('[data-diff]');
    if (d) { S.settings.difficulty = d.dataset.diff; save(); const top = $('#modal').scrollTop; openSettings(); $('#modal').scrollTop = top; loadCurrentQuiet(); return; }
    const m = e.target.closest('[data-mini]');
    if (m && !m.disabled) {
      const k = m.dataset.mini; S.settings[k] = k === 'length' ? +m.dataset.v : m.dataset.v; save(); applyLook();
      const top = $('#modal').scrollTop; openSettings(); $('#modal').scrollTop = top;
      if (k === 'length') loadCurrentQuiet(); else renderBoard();
      return;
    }
    const t = e.target.closest('[data-theme-pick]');
    if (t) {
      const id = t.dataset.themePick;
      if (S.unlocked.themes.includes(id)) { S.settings.theme = id; save(); applyLook(); const top = $('#modal').scrollTop; openSettings(); $('#modal').scrollTop = top; }
      else toast(`Unlock ${THEMES[id].name} in the shop (🪙 ${THEMES[id].price}) or win it from a chest!`, 2400);
      return;
    }
    if (e.target.id === 'exp') {
      const { games, ...rest } = S; const code = btoa(unescape(encodeURIComponent(JSON.stringify(rest))));
      modal('📤 Save code', `<p class="small muted">Copy this code, then paste it into “Load save code” on your other device.</p><textarea class="code" readonly id="code">${code}</textarea><div class="btn-row"><button class="btn" id="cp">Copy</button></div>`, openSettings);
      $('#cp').onclick = () => { const ta = $('#code'); ta.select(); (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => toast('Copied!'), () => { document.execCommand('copy'); toast('Copied!'); }); };
    }
    if (e.target.id === 'imp') {
      modal('📥 Load save code', `<p class="small muted">Paste a save code. This replaces the progress on this device.</p><textarea class="code" id="code" placeholder="Paste code here"></textarea><div class="btn-row"><button class="btn" id="ld">Load</button></div>`, openSettings);
      $('#ld').onclick = () => {
        try { const p = JSON.parse(decodeURIComponent(escape(atob($('#code').value.trim())))); if (!p || !p.settings) throw 0; localStorage.setItem(SAVE_KEY, JSON.stringify({ ...p, games: {} })); load(); onClose = null; closeModal(); loadCurrent(); toast('Save loaded!'); }
        catch (err) { toast('That code didn’t work'); }
      };
    }
    if (e.target.id === 'reset-scores') confirmBox('Reset scores?', 'This clears your points, level, streaks, statistics, history and trophies. Your coins, hints, themes and settings are kept.', 'Reset scores', () => {
      Object.assign(S, { xp: 0, totalScore: 0, bestGame: 0, totalPlayed: 0, totalWins: 0, streak: 0, bestStreak: 0, noHintWins: 0, dailyWins: 0, legendaries: 0, winsSinceChest: 0, wonLens: [], stats: {}, history: [], achievements: {}, games: {} });
      S.unlocked.titles = ['Rookie']; S.title = 'Rookie'; save(); loadCurrent(); toast('Scores reset');
    });
    if (e.target.id === 'reset-all') confirmBox('Erase everything?', 'This wipes <b>all</b> progress: scores, coins, hints, unlocked themes, tiles and settings. It can’t be undone.', 'Erase everything', () => {
      try { localStorage.removeItem(SAVE_KEY); } catch (err) {}
      load(); S.seenHelp = true; save(); loadCurrent(); toast('Fresh start!');
    });
  };
}
function loadCurrentQuiet() {
  const { mode, length } = S.settings, k = gameKey(mode, length); let g = S.games[k];
  if (g && g.status === 'play' && g.guesses.length === 0 && g.hintsUsed === 0) { delete S.games[k]; g = null; }
  if (!g) { g = newGame(mode, length); S.games[k] = g; save(); }
  G = g; typed = ''; renderAll();
}

/* ---------------- Help ---------------- */
function openHelp() {
  const ex = (w, i, cls) => `<div class="ex">${[...w].map((c, j) => `<div class="tile ${j === i ? cls : ''}" style="${j === i ? '' : 'border-color:var(--line)'}">${c}</div>`).join('')}</div>`;
  modal('How to play Wordy', `
    <p>Guess the hidden word. Pick a length from <b>4 to 8 letters</b> — there are <b>${TOTAL_WORDS.toLocaleString()} words</b> you can guess with.</p>
    <ul class="help-list">
      <li>Each guess must be a real word. Press <b>Enter</b> to submit.</li>
      <li>After each guess the tiles change colour to show how close you were.</li>
    </ul>
    ${ex('crane', 0, 'correct')}<p class="small"><b>C</b> is in the word and in the right spot.</p>
    ${ex('pilot', 1, 'present')}<p class="small"><b>I</b> is in the word but in the wrong spot.</p>
    ${ex('vague', 3, 'absent')}<p class="small"><b>U</b> is not in the word.</p>
    <h3>Modes</h3>
    <ul class="help-list"><li><b>Daily</b> — one puzzle per length per day, the same for everyone. ×1.5 points.</li><li><b>Endless</b> — play as many words as you like.</li></ul>
    <h3>Points &amp; prizes</h3>
    <ul class="help-list">
      <li>Points grow with word length, fewer guesses, harder difficulty and your win streak.</li>
      <li>Every win earns <b>coins 🪙</b> and <b>XP ⭐</b>. Level up for bonus coins, hints and new titles.</li>
      <li>Open <b>prize chests 🎁</b> for coins, hints, themes and tile styles — Common, Rare, Epic or Legendary.</li>
      <li>Unlock <b>${ACH.length} trophies 🏆</b>, and spend coins in the <b>Prize Shop</b>.</li>
      <li>Stuck? Spend a <b>hint 💡</b> to reveal a letter or clear 3 wrong keys (costs some points).</li>
    </ul>
    <p class="small muted">Change difficulty, look, prizes and reset your score in ⚙️ Settings. Works with your keyboard on a PC or the on-screen keys on a phone.</p>
    <div class="btn-row"><button class="btn" id="help-go">Let’s play!</button></div>`);
  $('#help-go').onclick = closeModal;
  if (!S.seenHelp) { S.seenHelp = true; save(); }
}

/* ---------------- Confetti ---------------- */
const cv = $('#confetti'), cx = cv.getContext('2d'); let parts = [], raf = 0;
function confetti(n = 150) {
  if (!S.settings.motion) return;
  cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
  const cs = getComputedStyle(document.body), cols = ['--correct', '--present', '--accent', '--accent2'].map(v => cs.getPropertyValue(v).trim()).concat(['#ffffff', '#f472b6']);
  for (let i = 0; i < n; i++) parts.push({ x: innerWidth / 2 + (Math.random() - .5) * 120, y: innerHeight * 0.42, vx: (Math.random() - .5) * 15, vy: -Math.random() * 15 - 4, r: Math.random() * 6 + 4, c: pick(cols), a: Math.random() * 6, va: (Math.random() - .5) * .35, life: 0 });
  if (!raf) raf = requestAnimationFrame(tick);
}
function tick() {
  const d = devicePixelRatio; cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter(p => p.life < 220 && p.y < innerHeight + 30);
  for (const p of parts) { p.life++; p.vy += .32; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c; cx.globalAlpha = Math.min(1, (220 - p.life) / 40); cx.fillRect(-p.r / 2, -p.r / 3, p.r, p.r * .66); cx.restore(); }
  raf = parts.length ? requestAnimationFrame(tick) : (cx.clearRect(0, 0, innerWidth, innerHeight), 0);
}

/* ---------------- Wire up ---------------- */
kbEl.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { press(b.dataset.k); b.blur(); } });
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('#modal-back').hidden) { if (e.key === 'Escape') closeModal(); return; }
  if (e.key === 'Enter') { e.preventDefault(); press('enter'); }
  else if (e.key === 'Backspace') press('back');
  else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
});
$('#mode-seg').onclick = e => { const b = e.target.closest('[data-mode]'); if (b && !busy) { S.settings.mode = b.dataset.mode; save(); loadCurrent(); } };
$('#len-pills').onclick = e => { const b = e.target.closest('[data-len]'); if (b && !busy) { S.settings.length = +b.dataset.len; save(); loadCurrent(); } };
$('#hint-reveal').onclick = () => useHint('reveal');
$('#hint-clear').onclick = () => useHint('clear');
$('#btn-help').onclick = openHelp;
$('#btn-stats').onclick = () => openStats();
$('#btn-trophies').onclick = openTrophies;
$('#btn-shop').onclick = openShop;
$('#btn-settings').onclick = openSettings;
$('#chip-coins').onclick = openShop; $('#chip-hints').onclick = openShop; $('#chip-level').onclick = () => openStats();
addEventListener('resize', sizeBoard);
document.addEventListener('visibilitychange', () => { if (!document.hidden && G && G.mode === 'daily' && G.day !== dayNumber() && $('#modal-back').hidden) loadCurrent(); });

load(); loadCurrent();
if (!S.seenHelp) setTimeout(openHelp, 400);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
// exposed for testing in the console
window.__wordy = { get state() { return S; }, get game() { return G; } };
})();
