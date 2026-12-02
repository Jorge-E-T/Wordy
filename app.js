/* =========================================================
   WORDY — game logic  (v2.0)
   Everything is saved in the browser (localStorage), so scores,
   streaks, prizes and settings carry over between sessions.
   Saves are signed, so coins and hints edited outside the game
   are wiped on the next load.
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

/* ---------------- Rules & balance ---------------- */
const DIFFS = {
  relaxed: { name: 'Relaxed', extra: 1, mult: 0.75, hard: false, hints: true, desc: 'One extra guess. Hints allowed. ×0.75 points.' },
  normal:  { name: 'Normal',  extra: 0, mult: 1,    hard: false, hints: true, desc: 'Classic rules. Hints allowed. ×1 points.' },
  hard:    { name: 'Hard',    extra: 0, mult: 1.5,  hard: true,  hints: true, desc: 'Found letters must be reused. ×1.5 points.' },
  expert:  { name: 'Expert',  extra: -1, mult: 2.5, hard: true,  hints: false, desc: 'One fewer guess, hard rules, no hints. ×2.5 points.' },
};
const baseGuesses = n => (n <= 5 ? 6 : 7);

// Hints are deliberately limited so they help when stuck but can't be farmed.
const HINT = {
  reveal: { after: 2, max: n => (n >= 7 ? 2 : 1), cost: used => used + 2, keepHidden: 2, scoreMult: 0.5 },
  clear:  { after: 1, max: () => 2, cost: () => 1, scoreMult: 0.85 },
};
const COINS_PER_POINT = 1 / 15;           // coins earned = score / 15
const KEYS_NEEDED = { standard: 5, rare: 8 };
const CHEST_ODDS = {                       // chance of legendary / epic / rare (rest is common)
  bronze: [0.004, 0.03, 0.18],
  silver: [0.01, 0.07, 0.28],
  gold:   [0.03, 0.14, 0.40],
};
const MAX_SHIELDS = 3;
const NO_REPEAT = 1500;                    // don't repeat any of your last 1,500 words

/* ---------------- Catalogue of unlockables ----------------
   src: free = owned from the start, shop = buy with coins (or win from a chest),
        legendary = only from Legendary chest prizes, trophy = reward for a trophy */
const CAT = {
  themes: { label: 'Themes', items: {
    aurora:   { name: 'Aurora',    src: 'free', c: ['#24124d', '#22c55e', '#eab308', '#a78bfa'] },
    daylight: { name: 'Daylight',  src: 'free', c: ['#fdf6ec', '#16a34a', '#d97706', '#ea580c'] },
    ocean:    { name: 'Ocean',     src: 'free', c: ['#064e6e', '#10b981', '#f59e0b', '#38bdf8'] },
    classic:  { name: 'Classic',   src: 'free', c: ['#121213', '#538d4e', '#b59f3b', '#3a3a3c'] },
    sunset:   { name: 'Sunset',    src: 'shop', price: 400,  c: ['#5b1733', '#f97316', '#facc15', '#fb7185'] },
    forest:   { name: 'Forest',    src: 'shop', price: 400,  c: ['#163a24', '#4ade80', '#fbbf24', '#86efac'] },
    mint:     { name: 'Mint',      src: 'shop', price: 450,  c: ['#0f4c3f', '#34d399', '#fcd34d', '#6ee7b7'] },
    coffee:   { name: 'Coffee',    src: 'shop', price: 500,  c: ['#3b2517', '#8fbc6a', '#e9b949', '#d4a373'] },
    candy:    { name: 'Candy',     src: 'shop', price: 550,  c: ['#ffe4f1', '#34d399', '#f9a8d4', '#8b5cf6'] },
    sakura:   { name: 'Sakura',    src: 'shop', price: 650,  c: ['#4a1f3d', '#f472b6', '#c084fc', '#f9a8d4'] },
    arctic:   { name: 'Arctic',    src: 'shop', price: 700,  c: ['#dcefff', '#0ea5e9', '#f59e0b', '#0284c7'] },
    neon:     { name: 'Neon',      src: 'shop', price: 800,  c: ['#0b0326', '#00e676', '#ff00e5', '#00f0ff'] },
    terminal: { name: 'Terminal',  src: 'shop', price: 800,  c: ['#031403', '#00c932', '#c8b400', '#00ff41'] },
    arcade:   { name: 'Arcade',    src: 'shop', price: 900,  c: ['#0a0a23', '#39ff14', '#ffea00', '#ff2079'] },
    cosmic:   { name: 'Cosmic',    src: 'shop', price: 1200, c: ['#1b0036', '#4cc9f0', '#f72585', '#f8f32b'] },
    lava:     { name: 'Lava',      src: 'shop', price: 1200, c: ['#4a0e00', '#ff6a00', '#facc15', '#ff4500'] },
    midnight: { name: 'Midnight Gold', src: 'shop', price: 2000, c: ['#1c1608', '#d4a017', '#9c7b3c', '#f5d76e'] },
    royal:    { name: 'Royal',     src: 'legendary', c: ['#1e1b6b', '#d4af37', '#8b5cf6', '#ffd700'] },
  } },
  skins: { label: 'Tile styles', items: {
    flat:   { name: 'Flat',   src: 'free', icon: '⬜', desc: 'Clean and simple.' },
    glossy: { name: 'Glossy', src: 'shop', price: 500,  icon: '🫧', desc: 'Shiny candy-coated tiles.' },
    wood:   { name: 'Wood',   src: 'shop', price: 600,  icon: '🪵', desc: 'Warm carved-wood grain.' },
    glow:   { name: 'Glow',   src: 'shop', price: 800,  icon: '✨', desc: 'Tiles that radiate light.' },
    pixel:  { name: 'Pixel',  src: 'shop', price: 800,  icon: '👾', desc: 'Chunky retro 8-bit blocks.' },
    marble: { name: 'Marble', src: 'shop', price: 1000, icon: '🏛️', desc: 'Polished veined stone.' },
    gem:    { name: 'Gem',    src: 'shop', price: 1200, icon: '💎', desc: 'Cut-crystal tiles.' },
    gold:   { name: 'Gold',   src: 'shop', price: 3000, icon: '🏅', desc: 'Shimmering solid-gold greens.' },
    holo:   { name: 'Holo',   src: 'legendary', icon: '🌈', desc: 'Shifting rainbow hologram.' },
  } },
  keyboards: { label: 'Keyboards', items: {
    standard: { name: 'Standard',   src: 'free', icon: '⌨️', desc: 'The classic keys.' },
    outline:  { name: 'Outline',    src: 'shop', price: 300, icon: '🔲', desc: 'Crisp outlined keys.' },
    candy:    { name: 'Candy Pills', src: 'shop', price: 400, icon: '🍬', desc: 'Round, bubbly keys.' },
    glass:    { name: 'Glass',      src: 'shop', price: 600, icon: '🪟', desc: 'Frosted see-through keys.' },
    mech:     { name: 'Mechanical', src: 'shop', price: 800, icon: '🎹', desc: 'Deep, clicky 3D keys.' },
  } },
  effects: { label: 'Win effects', items: {
    confetti:  { name: 'Confetti',  src: 'free', icon: '🎊', desc: 'A classic burst of paper.' },
    stars:     { name: 'Stars',     src: 'shop', price: 400, icon: '⭐', desc: 'A shower of twinkling stars.' },
    hearts:    { name: 'Hearts',    src: 'shop', price: 400, icon: '💖', desc: 'Floating love for your words.' },
    coins:     { name: 'Coin Rain', src: 'shop', price: 700, icon: '🪙', desc: 'Spinning gold coins.' },
    emoji:     { name: 'Emoji Party', src: 'shop', price: 900, icon: '🥳', desc: 'Party emoji everywhere.' },
    fireworks: { name: 'Fireworks', src: 'legendary', icon: '🎆', desc: 'A real fireworks show.' },
  } },
  fanfares: { label: 'Win sounds', items: {
    classic: { name: 'Classic Fanfare', src: 'free', icon: '🎺', desc: 'Poppers, trumpets and sparkles.' },
    chimes:  { name: 'Chimes',     src: 'shop', price: 400, icon: '🔔', desc: 'Bright ringing bells.' },
    arcade:  { name: '8-Bit',      src: 'shop', price: 500, icon: '🕹️', desc: 'Retro arcade victory.' },
    jazz:    { name: 'Jazz Hands', src: 'shop', price: 700, icon: '🎷', desc: 'A swinging brass stab.' },
    royal:   { name: 'Royal Herald', src: 'legendary', icon: '👑', desc: 'Drumroll and royal trumpets.' },
  } },
  avatars: { label: 'Avatars', items: {
    '🙂': { name: 'Smiley', src: 'free' },
    '🐸': { name: 'Frog', src: 'shop', price: 300 }, '🐼': { name: 'Panda', src: 'shop', price: 300 }, '🦊': { name: 'Fox', src: 'shop', price: 300 },
    '🐧': { name: 'Penguin', src: 'shop', price: 300 }, '🐝': { name: 'Bee', src: 'shop', price: 300 },
    '🦉': { name: 'Owl', src: 'shop', price: 600 }, '🐯': { name: 'Tiger', src: 'shop', price: 600 }, '🦁': { name: 'Lion', src: 'shop', price: 600 },
    '🐳': { name: 'Whale', src: 'shop', price: 600 }, '🤖': { name: 'Robot', src: 'shop', price: 600 },
    '🦄': { name: 'Unicorn', src: 'shop', price: 1000 }, '👽': { name: 'Alien', src: 'shop', price: 1000 }, '🦖': { name: 'T-Rex', src: 'shop', price: 1000 }, '🐲': { name: 'Dragon', src: 'shop', price: 1000 },
    '👑': { name: 'Crown', src: 'legendary' },
    '🦅': { name: 'Eagle', src: 'trophy' }, '🦇': { name: 'Bat', src: 'trophy' }, '🧠': { name: 'Big Brain', src: 'trophy' },
    '⚡': { name: 'Lightning', src: 'trophy' }, '💀': { name: 'Skull', src: 'trophy' }, '🐙': { name: 'Octopus', src: 'trophy' },
  } },
};
const LEVEL_TITLES = ['Rookie', 'Word Nerd', 'Vowel Voyager', 'Consonant Captain', 'Puzzle Prodigy', 'Letter Lord', 'Wordsmith', 'Lexicon Legend', 'Grandmaster of Words', 'The Dictionary'];
const CHEST_TITLES = ['Spelling Bee', 'Alphabet Ace', 'Letter Ninja', 'Vocab Viking', 'Syllable Sorcerer', 'Word Wizard', 'Lucky Guesser', 'Tile Tamer'];

const clean = g => g && g.won && !g.hintsUsed;
const ACH = [
  { id: 'first',    i: '🎉', n: 'First Win',        d: 'Win your first game.',                     r: 20,  t: s => s.totalWins >= 1 },
  { id: 'ten',      i: '🔟', n: 'Getting Good',     d: 'Win 10 games.',                            r: 50,  t: s => s.totalWins >= 10 },
  { id: 'fifty',    i: '🏅', n: 'Half Century',     d: 'Win 50 games.',                            r: 150, t: s => s.totalWins >= 50 },
  { id: 'hundred',  i: '💯', n: 'Centurion',        d: 'Win 100 games.',                           r: 300, t: s => s.totalWins >= 100, u: ['titles', 'Centurion'] },
  { id: 'streak3',  i: '🔥', n: 'Hat Trick',        d: 'Win 3 in a row.',                          r: 30,  t: s => s.bestStreak >= 3 },
  { id: 'streak7',  i: '🌶️', n: 'Week Warrior',     d: 'Win 7 in a row.',                          r: 80,  t: s => s.bestStreak >= 7 },
  { id: 'streak30', i: '☄️', n: 'Unstoppable',      d: 'Win 30 in a row.',                         r: 400, t: s => s.bestStreak >= 30, u: ['titles', 'Unstoppable'] },
  { id: 'two',      i: '🎯', n: 'Sharpshooter',     d: 'Solve in 2 guesses with no hints.',        r: 80,  t: (s, g) => clean(g) && g.guesses.length === 2 },
  { id: 'one',      i: '🦄', n: 'Hole in One',      d: 'Solve on your very first guess.',          r: 300, t: (s, g) => clean(g) && g.guesses.length === 1, u: ['titles', 'Mind Reader'] },
  { id: 'clutch',   i: '😅', n: 'Clutch',           d: 'Win on your final guess.',                 r: 30,  t: (s, g) => g && g.won && g.guesses.length === g.max },
  { id: 'poly',     i: '🌈', n: 'Polyglot',         d: 'Win with every word length (4–8).',        r: 150, t: s => LENGTHS.every(n => s.wonLens.includes(n)) },
  { id: 'eight',    i: '🐙', n: 'Eight Arms',       d: 'Win an 8-letter game with no hints.',      r: 60,  t: (s, g) => clean(g) && g.len === 8, u: ['avatars', '🐙'] },
  { id: 'eight10',  i: '📏', n: 'Long Haul',        d: 'Win 10 eight-letter games.',               r: 200, t: s => s.eightWins >= 10 },
  { id: 'purist',   i: '🧘', n: 'Purist',           d: 'Win 10 games without hints.',              r: 100, t: s => s.noHintWins >= 10 },
  { id: 'purist50', i: '🧠', n: 'Pure Genius',      d: 'Win 50 games without hints.',              r: 300, t: s => s.noHintWins >= 50, u: ['avatars', '🧠'] },
  { id: 'hardcore', i: '😤', n: 'Hardcore',         d: 'Win a game on Expert.',                    r: 100, t: (s, g) => g && g.won && g.diff === 'expert' },
  { id: 'expert10', i: '💀', n: 'Expert Elite',     d: 'Win 10 games on Expert.',                  r: 300, t: s => s.expertWins >= 10, u: ['avatars', '💀'] },
  { id: 'speed',    i: '⚡', n: 'Speed Demon',      d: 'Win in under 45 seconds with no hints.',   r: 120, t: (s, g) => clean(g) && g.secs > 0 && g.secs < 45, u: ['avatars', '⚡'] },
  { id: 'owl',      i: '🦇', n: 'Night Owl',        d: 'Win a game between midnight and 4am.',     r: 60,  t: (s, g) => g && g.won && new Date().getHours() < 4, u: ['avatars', '🦇'] },
  { id: 'comeback', i: '💪', n: 'Comeback Kid',     d: 'Win right after losing 3 in a row.',       r: 80,  t: (s, g) => g && g.won && g.comeback },
  { id: 'daily7',   i: '📅', n: 'Daily Devotee',    d: 'Win 7 Daily puzzles.',                     r: 100, t: s => s.dailyWins >= 7 },
  { id: 'dstreak7', i: '🦅', n: 'Perfect Week',     d: 'Win a Daily 7 days in a row.',             r: 250, t: s => s.dailyStreak >= 7, u: ['avatars', '🦅'] },
  { id: 'daily30',  i: '🗓️', n: 'Daily Legend',     d: 'Win 30 Daily puzzles.',                    r: 400, t: s => s.dailyWins >= 30, u: ['titles', 'Daily Legend'] },
  { id: 'score10k', i: '💰', n: 'High Roller',      d: 'Reach 10,000 total points.',               r: 200, t: s => s.totalScore >= 10000 },
  { id: 'score100k',i: '👑', n: 'Wordy Royalty',    d: 'Reach 100,000 total points.',              r: 1000, t: s => s.totalScore >= 100000, u: ['titles', 'Wordy Royalty'] },
  { id: 'level10',  i: '🚀', n: 'Liftoff',          d: 'Reach level 10.',                          r: 250, t: s => levelOf(s.xp).level >= 10 },
  { id: 'level25',  i: '🛰️', n: 'Veteran',          d: 'Reach level 25.',                          r: 600, t: s => levelOf(s.xp).level >= 25, u: ['titles', 'Veteran'] },
  { id: 'chest1',   i: '🎁', n: 'Treasure!',        d: 'Open your first prize chest.',             r: 20,  t: s => s.chestsOpened >= 1 },
  { id: 'chest10',  i: '🗝️', n: 'Treasure Hunter',  d: 'Open 10 prize chests.',                    r: 150, t: s => s.chestsOpened >= 10 },
  { id: 'goldchest',i: '🥇', n: 'Golden Touch',     d: 'Earn a Gold chest.',                       r: 100, t: s => s.goldChests >= 1 },
  { id: 'legend',   i: '🌟', n: 'Lucky Star',       d: 'Win a Legendary prize.',                   r: 100, t: s => s.legendaries >= 1 },
  { id: 'shield',   i: '🛡️', n: 'Saved!',           d: 'Have a Streak Shield save your streak.',   r: 40,  t: s => s.shieldsUsed >= 1 },
  { id: 'spender',  i: '🛍️', n: 'Big Spender',      d: 'Spend 5,000 coins in the shop.',           r: 250, t: s => s.coinsSpent >= 5000 },
  { id: 'collector',i: '🎨', n: 'Collector',        d: 'Own 8 themes.',                            r: 200, t: s => s.unlocked.themes.length >= 8 },
  { id: 'fashion',  i: '👗', n: 'Fashionista',      d: 'Own 5 tile styles.',                       r: 200, t: s => s.unlocked.skins.length >= 5 },
  { id: 'zoo',      i: '🦁', n: 'Menagerie',        d: 'Own 8 avatars.',                           r: 200, t: s => s.unlocked.avatars.length >= 8 },
  { id: 'dj',       i: '🎧', n: 'DJ',               d: 'Own 3 win sounds.',                        r: 150, t: s => s.unlocked.fanfares.length >= 3 },
];

/* ---------------- Save / load (signed) ---------------- */
function defaults() {
  return {
    v: 2,
    settings: { length: 5, mode: 'daily', difficulty: 'normal', hardMode: false, theme: 'aurora', shape: 'rounded', skin: 'flat',
      keyboard: 'standard', effect: 'confetti', fanfare: 'classic',
      colorblind: false, largeText: false, motion: true, sound: true, volume: 70, winSound: true, keySounds: true, haptics: true,
      chests: true, chestFreq: 'standard', chestAuto: false, confetti: true, trophyAlerts: true, showHints: true },
    coins: 30, hintTokens: 1, shields: 0, chestKeys: 0, xp: 0, totalScore: 0, bestGame: 0,
    totalPlayed: 0, totalWins: 0, streak: 0, bestStreak: 0, noHintWins: 0, dailyWins: 0, dailyStreak: 0, lastDailyWinDay: null,
    expertWins: 0, eightWins: 0, lossRun: 0, legendaries: 0, chestsOpened: 0, goldChests: 0, shieldsUsed: 0, coinsSpent: 0,
    wonLens: [], stats: {}, history: [], achievements: {},
    unlocked: { themes: [], skins: [], keyboards: [], effects: [], fanfares: [], avatars: [], titles: ['Rookie'] },
    title: 'Rookie', avatar: '🙂', games: {}, recent: [], seenHelp: false, seenV2: true,
  };
}
const SALT = 'wordy·v2·🔐';
const sign = str => hashStr(SALT + str).toString(36) + hashStr(str + SALT + str.length).toString(36);
const encW = w => '~' + btoa(w.split('').reverse().join(''));
const decW = w => (typeof w === 'string' && w[0] === '~') ? atob(w.slice(1)).split('').reverse().join('') : w;
const pack = obj => JSON.stringify(obj, (k, v) => (k === 'answer' ? encW(v) : v));
const unpack = str => JSON.parse(str, (k, v) => (k === 'answer' ? decW(v) : v));

let S, tampered = false;
function ensureFree() {
  for (const cat in CAT) for (const [id, it] of Object.entries(CAT[cat].items)) if (it.src === 'free' && !S.unlocked[cat].includes(id)) S.unlocked[cat].push(id);
}
function load() {
  const d = defaults(); tampered = false; let p = null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const w = JSON.parse(raw);
      if (w && typeof w.d === 'string') { p = unpack(w.d); if (sign(w.d) !== w.s) tampered = true; }
      else p = w;  // save from v1 (unsigned) — accepted once, then signed
    }
  } catch (e) { p = null; }
  S = p ? Object.assign(d, p) : d;
  S.settings = Object.assign(defaults().settings, (p && p.settings) || {});
  S.unlocked = Object.assign(defaults().unlocked, (p && p.unlocked) || {});
  for (const k of Object.keys(defaults().unlocked)) if (!Array.isArray(S.unlocked[k])) S.unlocked[k] = [];
  if (!KEYS_NEEDED[S.settings.chestFreq]) S.settings.chestFreq = 'standard';
  ensureFree();
  if (!S.unlocked.avatars.includes(S.avatar)) S.avatar = '🙂';
  for (const [cat, key] of [['themes', 'theme'], ['skins', 'skin'], ['keyboards', 'keyboard'], ['effects', 'effect'], ['fanfares', 'fanfare']])
    if (!S.unlocked[cat].includes(S.settings[key])) S.settings[key] = Object.keys(CAT[cat].items)[0];
  S.seenV2 = p ? !!p.seenV2 : true; S.v = 2;
  if (tampered) { S.coins = 0; S.hintTokens = 0; S.shields = 0; S.chestKeys = 0; }
  const today = dateKey();
  for (const k of Object.keys(S.games)) if (k.startsWith('daily|') && !k.includes(today)) delete S.games[k];
  save();
}
let saveWarned = false;
function save() {
  try { const d = pack(S); localStorage.setItem(SAVE_KEY, JSON.stringify({ d, s: sign(d) })); }
  catch (e) { if (!saveWarned) { saveWarned = true; toast('Your browser is blocking storage — progress may not be saved.'); } }
}
function lenStats(n) { return S.stats[n] || (S.stats[n] = { played: 0, won: 0, streak: 0, maxStreak: 0, dist: Array(9).fill(0) }); }
const owns = (cat, id) => S.unlocked[cat].includes(id);
function unlock(cat, id) { if (!owns(cat, id)) { S.unlocked[cat].push(id); return true; } return false; }
const itemName = (cat, id) => cat === 'titles' ? `“${id}”` : (CAT[cat].items[id] || {}).name || id;

/* ---------------- Level ---------------- */
function levelOf(xp) { const level = Math.floor(Math.sqrt(xp / 120)) + 1; const cur = (level - 1) ** 2 * 120, next = level ** 2 * 120; return { level, pct: Math.round((xp - cur) / (next - cur) * 100), toNext: next - xp }; }

/* ---------------- Sound ---------------- */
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
function tone(freq, dur = 0.08, type = 'sine', vol = 0.07, delay = 0, slideTo = 0) {
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(delay = 0, dur = 0.25, vol = 0.25, freq = 2400, type = 'bandpass') {
  const ac = audio(); if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + delay;
  src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = 0.8; g.gain.setValueAtTime(vol, t);
  src.connect(f).connect(g).connect(master); src.start(t);
}
const FANFARES = {
  classic(big) {
    noise(0, .25, .25, 1800 + Math.random() * 1200); noise(0.09, .25, .2, 2600); if (big) noise(0.2, .25, .2, 2000);
    const line = [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36], [784, 0.52], [1047, 0.64]];
    for (const [f, t] of line) { tone(f, 0.22, 'triangle', 0.09, 0.15 + t); tone(f / 2, 0.22, 'square', 0.025, 0.15 + t); }
    [523, 659, 784, 1047, 1319].forEach(f => { tone(f, 1.3, 'triangle', 0.05, 0.95); tone(f * 1.005, 1.3, 'sine', 0.03, 0.95); });
    tone(131, 1.2, 'sawtooth', 0.025, 0.95);
    for (let i = 0; i < (big ? 18 : 11); i++) tone(1800 + Math.random() * 2200, 0.12, 'sine', 0.035, 1.0 + i * 0.08 + Math.random() * 0.04);
  },
  chimes(big) {
    const notes = [1047, 1319, 1568, 2093, 1568, 2093, 2637];
    notes.forEach((f, i) => { tone(f, 1.6, 'sine', 0.08, i * 0.13); tone(f * 2.76, 0.6, 'sine', 0.015, i * 0.13); });
    if (big) [2093, 2637, 3136].forEach((f, i) => tone(f, 2, 'sine', 0.05, 1 + i * 0.1));
  },
  arcade(big) {
    [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.09, 'square', 0.05, i * 0.06));
    [[1568, .5], [2093, .62], [1568, .74], [2093, .86]].forEach(([f, t]) => tone(f, 0.1, 'square', 0.045, t));
    tone(988, 0.08, 'square', 0.04, 1.05); tone(1319, 0.35, 'square', 0.04, 1.13);
    if (big) tone(200, 0.6, 'square', 0.03, 1.3, 1600);
  },
  jazz(big) {
    const stab = (t, root) => [root, root * 1.26, root * 1.5, root * 1.89].forEach(f => { tone(f, 0.28, 'sawtooth', 0.022, t); tone(f, 0.3, 'triangle', 0.035, t); });
    stab(0, 349); stab(0.36, 349); stab(0.6, 392); stab(1.0, 523);
    [131, 165, 196, 220, 262].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, i * 0.2));
    noise(0, .08, .12, 8000, 'highpass'); noise(.36, .08, .12, 8000, 'highpass'); noise(1.0, .5, .18, 7000, 'highpass');
    if (big) tone(1047, 0.8, 'sawtooth', 0.02, 1.0, 1400);
  },
  royal(big) {
    for (let i = 0; i < 14; i++) noise(i * 0.045, .12, .18, 180, 'lowpass');
    noise(0.66, .6, .35, 140, 'lowpass');
    const tr = [[392, .7, .18], [392, .9, .12], [523, 1.02, .18], [659, 1.22, .18], [784, 1.42, .55]];
    for (const [f, t, d] of tr) { tone(f, d, 'sawtooth', 0.04, t); tone(f, d, 'triangle', 0.06, t); tone(f * 2, d, 'sine', 0.015, t); }
    [392, 523, 659, 784, 1047].forEach(f => tone(f, 1.6, 'triangle', 0.045, 1.95));
    if (big) for (let i = 0; i < 12; i++) tone(2000 + Math.random() * 2000, .1, 'sine', .03, 2 + i * .07);
  },
};
function celebrate(big = false, which = S.settings.fanfare) { if (S.settings.winSound) (FANFARES[which] || FANFARES.classic)(big); }
const sfx = {
  key: () => S.settings.keySounds && tone(520, 0.04, 'triangle', 0.035),
  del: () => S.settings.keySounds && tone(300, 0.05, 'triangle', 0.03),
  flip: i => tone(380 + i * 40, 0.09, 'sine', 0.05),
  bad: () => tone(180, 0.15, 'sawtooth', 0.03),
  win: big => celebrate(big),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'sine', 0.06, i * 0.15)),
  coin: () => { tone(988, 0.08, 'square', 0.03); tone(1319, 0.2, 'square', 0.03, 0.08); },
  chest: () => [440, 554, 659, 880, 1109].forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, i * 0.07)),
  shield: () => { tone(300, 0.4, 'triangle', 0.06, 0, 900); tone(900, 0.4, 'sine', 0.04, 0.3); },
};
const buzz = ms => { if (S.settings.haptics && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} };

/* ---------------- Game state ---------------- */
let G = null, typed = '', busy = false;

function gameKey(mode, n) { return mode === 'daily' ? `daily|${dateKey()}|${n}` : `endless|${n}`; }
function newGame(mode, n) {
  const diff = S.settings.difficulty, D = DIFFS[diff];
  let answer;
  if (mode === 'daily') answer = dailyAnswer(n, dayNumber());
  else {
    const all = lists(n).answers, seen = new Set(S.recent);
    const fresh = all.filter(w => !seen.has(w));
    answer = pick(fresh.length ? fresh : all);
  }
  return { mode, len: n, answer, guesses: [], max: baseGuesses(n) + D.extra, diff, hard: D.hard || S.settings.hardMode,
    status: 'play', hintsUsed: 0, reveals: 0, clears: 0, revealed: {}, cleared: [], day: dayNumber(), started: 0, result: null };
}
function fixGame(g) {   // upgrade games saved by v1
  if (g.reveals == null) g.reveals = Object.keys(g.revealed || {}).length;
  if (g.clears == null) g.clears = Math.ceil((g.cleared || []).length / 3);
  return g;
}
function loadCurrent() {
  const { mode, length } = S.settings, k = gameKey(mode, length);
  let g = S.games[k];
  if (g && g.status === 'play' && g.guesses.length === 0 && g.hintsUsed === 0 &&
      (g.diff !== S.settings.difficulty || g.hard !== (DIFFS[S.settings.difficulty].hard || S.settings.hardMode))) g = null;
  if (!g) { g = newGame(mode, length); S.games[k] = g; save(); }
  G = fixGame(g); typed = '';
  renderAll();
  if (G.status !== 'play') setTimeout(() => openResult(false), 350);
}
function loadCurrentQuiet() {
  const { mode, length } = S.settings, k = gameKey(mode, length); let g = S.games[k];
  if (g && g.status === 'play' && g.guesses.length === 0 && g.hintsUsed === 0) { delete S.games[k]; g = null; }
  if (!g) { g = newGame(mode, length); S.games[k] = g; save(); }
  G = fixGame(g); typed = ''; renderAll();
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
        else if (G.revealed[c]) t.innerHTML = `<span class="ghost">${G.revealed[c]}</span>`;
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
  $('#avatar').textContent = S.avatar;
  const need = KEYS_NEEDED[S.settings.chestFreq];
  $('#chip-keys').hidden = !S.settings.chests;
  $('#keys').textContent = `${Math.min(S.chestKeys, need)}/${need}`;
  $('#chip-shield').hidden = !S.shields; $('#shields').textContent = S.shields;
  document.querySelectorAll('#mode-seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === S.settings.mode));
  $('#len-pills').innerHTML = LENGTHS.map(n => `<button data-len="${n}" class="${n === S.settings.length ? 'on' : ''}" aria-label="${n} letters">${n}</button>`).join('');
  const D = DIFFS[G.diff];
  const label = G.mode === 'daily' ? `Wordy #${G.day + 1}` : 'Endless';
  $('#subline').innerHTML = `${label} · <span class="badge">${D.name}${G.hard && !D.hard ? ' + Hard rules' : ''}</span> · ${G.max} guesses · 🔥 ${S.streak}`;
  $('#hintbar').hidden = !(D.hints && S.settings.showHints && G.status === 'play');
  for (const kind of ['reveal', 'clear']) {
    const h = hintStatus(kind), b = $('#hint-' + kind);
    b.classList.toggle('locked', !h.ok); b.title = h.ok ? '' : h.reason;
    b.innerHTML = kind === 'reveal'
      ? `<span>💡</span> Reveal a letter <b>${h.cost}💡</b>`
      : `<span>🧹</span> Clear 3 keys <b>${h.cost}💡</b>`;
  }
}
function applyLook() {
  const s = S.settings, b = document.body;
  b.dataset.theme = s.theme;
  b.classList.toggle('cb', s.colorblind);
  b.classList.toggle('large', s.largeText);
  b.classList.toggle('nomotion', !s.motion);
  b.className = b.className.split(' ').filter(c => !/^(shape|skin|kb)-/.test(c)).join(' ');
  b.classList.add('shape-' + s.shape, 'skin-' + s.skin, 'kb-' + s.keyboard);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = getComputedStyle(b).getPropertyValue('--bg1').trim() || '#1a1033';
}
function renderAll() { applyLook(); renderBoard(); renderKeyboard(); renderHUD(); }

/* ---------------- Toasts ---------------- */
function toast(msg, ms = 1600, cls = '') {
  const t = document.createElement('div'); t.className = 'toast ' + cls; t.innerHTML = msg;
  (cls.includes('trophy') ? $('#toasts-b') : $('#toasts')).appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
}
function bump(id) { const e = $(id); if (!e) return; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }

/* ---------------- Input ---------------- */
function press(k) {
  if (busy || !G || G.status !== 'play' || !$('#modal-back').hidden) return;
  if (k === 'enter') return submit();
  if (k === 'back') { if (typed.length) { typed = typed.slice(0, -1); sfx.del(); updateCurrentRow(); } return; }
  if (/^[a-z]$/.test(k) && typed.length < G.len) { if (!G.started) G.started = Date.now(); typed += k; sfx.key(); buzz(8); updateCurrentRow(); }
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
  if (won || lost) { G.status = won ? 'won' : 'lost'; G.secs = G.started ? Math.round((Date.now() - G.started) / 1000) : 0; }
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
function hintStatus(kind) {
  const H = HINT[kind];
  const used = kind === 'reveal' ? G.reveals : G.clears, cost = H.cost(used), max = H.max(G.len);
  const no = reason => ({ ok: false, reason, cost });
  if (G.status !== 'play') return no('Game over');
  if (kind === 'reveal' && G.mode === 'daily') return no('No letter reveals in the Daily — try 🧹 Clear instead');
  if (G.guesses.length < H.after) return no(`Make ${H.after} guess${H.after > 1 ? 'es' : ''} first`);
  if (used >= max) return no(`Only ${max} per game`);
  if (kind === 'reveal') {
    const hidden = G.len - correctPositions().size - Object.keys(G.revealed).length;
    if (hidden <= H.keepHidden) return no(`You've nearly got it — figure out the last ${hidden} yourself!`);
  } else if (!unusedWrongLetters().length) return no('No wrong letters left to clear');
  if (S.hintTokens < cost) return no(`Needs ${cost} hint token${cost > 1 ? 's' : ''} — earn more from chests and levels`);
  return { ok: true, cost };
}
function useHint(kind) {
  if (busy) return;
  const h = hintStatus(kind);
  if (!h.ok) { toast(h.reason, 2200); sfx.bad(); return; }
  if (kind === 'reveal') {
    const known = correctPositions();
    const open = [...Array(G.len).keys()].filter(i => !known.has(i) && !G.revealed[i]);
    const i = pick(open); G.revealed[i] = G.answer[i]; G.reveals++;
    toast(`${ord(i + 1)} letter is <b>${G.answer[i].toUpperCase()}</b><br><small>Score ×${HINT.reveal.scoreMult} · no chest keys this game</small>`, 2600);
  } else {
    const pool = unusedWrongLetters(), chosen = [];
    while (chosen.length < 3 && pool.length) chosen.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    G.cleared.push(...chosen); G.clears++;
    toast(`Removed ${chosen.map(c => c.toUpperCase()).join(', ')}`);
  }
  S.hintTokens -= h.cost; G.hintsUsed++; save(); sfx.coin(); bump('#chip-hints');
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
  if (!G.hintsUsed) mults.push(['No hints', 1.2]);
  if (G.reveals) mults.push([`${G.reveals} letter${G.reveals > 1 ? 's' : ''} revealed`, +(HINT.reveal.scoreMult ** G.reveals).toFixed(2)]);
  if (G.clears) mults.push([`${G.clears} clear${G.clears > 1 ? 's' : ''} used`, +(HINT.clear.scoreMult ** G.clears).toFixed(2)]);
  for (const [, m] of mults) s *= m;
  s = Math.round(s);
  const streakBonus = G.reveals ? 0 : Math.min(S.streak, 30) * 10;
  s += streakBonus;
  return { total: s, lines, mults, streakBonus };
}
function keysForWin() {
  if (G.reveals) return 0;
  let k = 1;
  if (G.guesses.length <= Math.floor(G.max / 2)) k++;
  if (G.mode === 'daily') k++;
  if (G.hard) k++;
  return k;
}
function chestTier() {
  if (!G.hintsUsed && (G.diff === 'expert' || G.guesses.length <= 2)) return 'gold';
  if (G.hard || G.mode === 'daily' || G.guesses.length <= Math.floor(G.max / 2)) return 'silver';
  return 'bronze';
}
function finishGame(won) {
  const st = lenStats(G.len);
  st.played++; S.totalPlayed++;
  const res = { won, score: 0, coins: 0, xp: 0, breakdown: null, chest: null, keys: 0, levelUp: null };
  const lvBefore = levelOf(S.xp).level;
  if (won) {
    G.comeback = S.lossRun >= 3; S.lossRun = 0;
    st.won++; st.streak++; st.maxStreak = Math.max(st.maxStreak, st.streak); st.dist[G.guesses.length]++;
    S.totalWins++; S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak);
    if (!S.wonLens.includes(G.len)) S.wonLens.push(G.len);
    if (!G.hintsUsed) S.noHintWins++;
    if (G.diff === 'expert') S.expertWins++;
    if (G.len === 8) S.eightWins++;
    if (G.mode === 'daily') {
      S.dailyWins++;
      if (S.lastDailyWinDay !== G.day) { S.dailyStreak = S.lastDailyWinDay === G.day - 1 ? S.dailyStreak + 1 : 1; S.lastDailyWinDay = G.day; }
    }
    const sc = scoreGame();
    res.score = sc.total; res.breakdown = sc; res.coins = Math.max(1, Math.round(sc.total * COINS_PER_POINT)); res.xp = sc.total;
    S.totalScore += sc.total; S.bestGame = Math.max(S.bestGame, sc.total); S.coins += res.coins; S.xp += sc.total;
    if (S.settings.chests) {
      res.keys = keysForWin(); S.chestKeys += res.keys;
      const need = KEYS_NEEDED[S.settings.chestFreq];
      if (S.chestKeys >= need) { S.chestKeys -= need; res.chest = chestTier(); }
    }
  } else {
    S.lossRun++;
    if (S.shields > 0 && S.streak > 0) { S.shields--; S.shieldsUsed++; res.shieldUsed = true; }
    else { st.streak = 0; S.streak = 0; }
    res.xp = 10; S.xp += 10;
  }
  const lvAfter = levelOf(S.xp).level;
  if (lvAfter > lvBefore) {
    const reward = 20 * lvAfter; S.coins += reward;
    const hint = lvAfter % 5 === 0; if (hint) S.hintTokens += 1;
    res.levelUp = { level: lvAfter, reward, hint };
    const t = LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.floor((lvAfter - 1) / 3))];
    if (unlock('titles', t)) res.newTitle = t;
  }
  G.result = res;
  S.recent = S.recent.filter(w => w !== G.answer); S.recent.push(G.answer);
  if (S.recent.length > NO_REPEAT) S.recent.splice(0, S.recent.length - NO_REPEAT);
  S.history.unshift({ w: G.answer, won, n: G.guesses.length, len: G.len, sc: res.score, d: dateKey(), m: G.mode, h: G.hintsUsed });
  if (S.history.length > 40) S.history.pop();
  save();

  if (won) {
    sfx.win(G.guesses.length <= 2); buzz([20, 60, 20, 60, 40]);
    const row = boardEl.children[G.guesses.length - 1];
    if (row && S.settings.motion) [...row.children].forEach((t, i) => setTimeout(() => { t.classList.remove('flip'); void t.offsetWidth; t.classList.add('win'); }, i * 90));
    const msgs = ['Genius!', 'Magnificent!', 'Impressive!', 'Splendid!', 'Great!', 'Phew!', 'Clutch!', 'Made it!'];
    toast(msgs[Math.min(G.guesses.length - 1, msgs.length - 1)], 1800);
    if (S.settings.confetti) confetti(G.guesses.length <= 2 ? 260 : 150);
  } else {
    sfx.lose(); toast(`The word was <b>${G.answer.toUpperCase()}</b>`, 2600);
    if (res.shieldUsed) setTimeout(() => { sfx.shield(); toast(`🛡️ Streak Shield used — your ${S.streak}-win streak is safe!`, 3000, 'trophy'); }, 900);
  }
  renderHUD();
  setTimeout(() => {
    checkAchievements(G);
    if (res.levelUp) { toast(`⭐ Level ${res.levelUp.level}! +${res.levelUp.reward} 🪙${res.levelUp.hint ? ' +1 💡' : ''}${res.newTitle ? `<br><small>New title: ${res.newTitle}</small>` : ''}`, 3200, 'trophy'); sfx.coin(); }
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
      let extra = '';
      if (a.u && unlock(a.u[0], a.u[1])) extra = ` · unlocked ${a.u[0] === 'avatars' ? 'avatar ' + a.u[1] : 'title ' + itemName('titles', a.u[1])}`;
      if (S.settings.trophyAlerts) { toast(`<span class="ti">${a.i}</span><span>Trophy: ${a.n}<small>+${a.r} 🪙${extra}</small></span>`, 3400, 'trophy'); sfx.coin(); }
      bump('#chip-coins');
    }
  }
  save(); renderHUD();
}

/* ---------------- Prize chest ---------------- */
function lockedItems(filter) {
  const out = [];
  for (const cat in CAT) for (const [id, it] of Object.entries(CAT[cat].items)) if (!owns(cat, id) && filter(it)) out.push([cat, id, it]);
  return out;
}
function rollPrize(tier) {
  const [L, E, R] = CHEST_ODDS[tier], r = Math.random();
  const rarity = r < L ? 'legendary' : r < L + E ? 'epic' : r < L + E + R ? 'rare' : 'common';
  let p;
  if (rarity === 'common') {
    if (Math.random() < 0.85) { const c = rint(8, 20); p = { i: '🪙', n: `${c} Coins`, coins: c }; }
    else p = { i: '💡', n: '1 Hint Token', hints: 1 };
  } else if (rarity === 'rare') {
    const roll = Math.random(), cheap = lockedItems(it => it.src === 'shop' && it.price <= 400), titles = CHEST_TITLES.filter(t => !owns('titles', t));
    if (roll < 0.45) { const c = rint(30, 60); p = { i: '💰', n: `${c} Coins`, coins: c }; }
    else if (roll < 0.65) p = { i: '💡', n: '1 Hint Token', hints: 1 };
    else if (roll < 0.75 && S.shields < MAX_SHIELDS) p = { i: '🛡️', n: 'Streak Shield', shield: 1 };
    else if (roll < 0.88 && titles.length) { const t = pick(titles); p = { i: '🏷️', n: `Title: “${t}”`, unlock: ['titles', t] }; }
    else if (cheap.length) { const [cat, id, it] = pick(cheap); p = { i: it.icon || (cat === 'avatars' ? id : '🎨'), n: `${it.name} (${CAT[cat].label.replace(/s$/, '')})`, unlock: [cat, id] }; }
    else { const c = rint(40, 70); p = { i: '💰', n: `${c} Coins`, coins: c }; }
  } else if (rarity === 'epic') {
    const pool = lockedItems(it => it.src === 'shop' && it.price > 400 && it.price < 3000);
    if (pool.length) { const [cat, id, it] = pick(pool); p = { i: it.icon || (cat === 'avatars' ? id : '🎨'), n: `${it.name} (${CAT[cat].label.replace(/s$/, '')})`, unlock: [cat, id] }; }
    else p = { i: '💎', n: '150 Coins + 1 Hint', coins: 150, hints: 1 };
  } else {
    S.legendaries++;
    const pool = lockedItems(it => it.src === 'legendary').concat(owns('skins', 'gold') ? [] : [['skins', 'gold', CAT.skins.items.gold]]);
    if (pool.length) { const [cat, id, it] = pick(pool); p = { i: it.icon || (cat === 'avatars' ? id : '🎨'), n: `${it.name} (${CAT[cat].label.replace(/s$/, '')})`, unlock: [cat, id] }; }
    else p = { i: '👑', n: '400 Coins + 2 Hints', coins: 400, hints: 2 };
  }
  p.rarity = rarity;
  if (p.coins) S.coins += p.coins;
  if (p.hints) S.hintTokens += p.hints;
  if (p.shield) S.shields = Math.min(MAX_SHIELDS, S.shields + 1);
  if (p.unlock) unlock(...p.unlock);
  S.chestsOpened++; if (tier === 'gold') S.goldChests++;
  save();
  return p;
}
const TIER = { bronze: { n: 'Bronze Chest', c: '#cd7f32', f: 'sepia(.6) saturate(1.4) hue-rotate(-15deg)' }, silver: { n: 'Silver Chest', c: '#cbd5e1', f: 'grayscale(.7) brightness(1.25)' }, gold: { n: 'Gold Chest', c: '#fbbf24', f: 'sepia(.3) saturate(2) hue-rotate(5deg) brightness(1.1)' } };
function openChest(tier, after) {
  const T = TIER[tier];
  modal(`🎁 ${T.n}`, `
    <p class="center muted small">Tap the chest to open it! ${tier === 'gold' ? 'Gold chests have the best odds.' : tier === 'silver' ? 'Silver chests have better odds.' : 'Win faster or harder for Silver and Gold chests.'}</p>
    <div class="chest-stage" id="chest-stage"><div class="rays" style="--rc:${T.c}"></div><button class="chest" id="chest" style="filter:${T.f} drop-shadow(0 12px 24px rgba(0,0,0,.4))" aria-label="Open chest">🎁</button></div>
    <div class="btn-row" id="chest-after" hidden></div>`);
  const btn = $('#chest');
  btn.onclick = () => {
    btn.onclick = null; sfx.chest(); buzz([30, 30, 60]);
    btn.classList.add('open');
    setTimeout(() => {
      const p = rollPrize(tier);
      const colors = { common: '#94a3b8', rare: '#3b82f6', epic: '#a855f7', legendary: '#fbbf24' };
      $('#chest-stage').innerHTML = `<div class="rays" style="--rc:${colors[p.rarity]};opacity:.4"></div><div class="prize"><div class="pi">${p.i}</div><span class="rar r-${p.rarity}">${p.rarity}</span><div class="pn">${p.n}</div></div>`;
      if (p.rarity === 'epic' || p.rarity === 'legendary') { celebrate(p.rarity === 'legendary'); if (S.settings.confetti) confetti(p.rarity === 'legendary' ? 320 : 160); }
      const a = $('#chest-after'); a.hidden = false;
      const useMap = { themes: 'theme', skins: 'skin', keyboards: 'keyboard', effects: 'effect', fanfares: 'fanfare' };
      const canUse = p.unlock && (useMap[p.unlock[0]] || p.unlock[0] === 'avatars' || p.unlock[0] === 'titles');
      a.innerHTML = (canUse ? `<button class="btn ghost" id="use-prize">Use it now</button>` : '') + `<button class="btn" id="chest-ok">Awesome!</button>`;
      const u = $('#use-prize');
      if (u) u.onclick = () => { const [cat, id] = p.unlock; if (cat === 'avatars') S.avatar = id; else if (cat === 'titles') S.title = id; else S.settings[useMap[cat]] = id; save(); applyLook(); renderHUD(); u.disabled = true; u.textContent = 'Equipped ✓'; };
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
  $('#modal-body').onclick = $('#modal-body').onchange = $('#modal-body').oninput = null;
  $('#modal-back').hidden = false; $('#modal').scrollTop = 0; onClose = closeCb || null;
}
function closeModal() { $('#modal-back').hidden = true; const c = onClose; onClose = null; c && c(); }
$('#modal-x').onclick = closeModal;
$('#modal-back').addEventListener('click', e => { if (e.target.id === 'modal-back') closeModal(); });
function keepScroll(fn) { const top = $('#modal').scrollTop; fn(); $('#modal').scrollTop = top; }

function confirmBox(title, text, okLabel, onOk, danger = true) {
  modal(title, `<p class="center">${text}</p><div class="btn-row"><button class="btn ghost" id="cf-no">Cancel</button><button class="btn ${danger ? 'danger' : ''}" id="cf-yes">${okLabel}</button></div>`);
  $('#cf-no').onclick = closeModal; $('#cf-yes').onclick = () => { closeModal(); onOk(); };
}

/* ---------------- Result screen ---------------- */
function tilesFor(word, cls = 'correct') { return `<div class="result-word">${[...word].map(c => `<div class="tile ${cls}">${c}</div>`).join('')}</div>`; }
function nextDailyIn() { const n = new Date(); const t = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n; const h = Math.floor(t / 36e5), m = Math.floor(t % 36e5 / 6e4), s = Math.floor(t % 6e4 / 1e3); return [h, m, s].map(x => String(x).padStart(2, '0')).join(':'); }
let cdTimer;
function keyLine(r) {
  if (!S.settings.chests || !r.won) return '';
  const need = KEYS_NEEDED[S.settings.chestFreq];
  if (G.reveals) return `<p class="center small muted">🔑 No chest keys — a letter was revealed.</p>`;
  return `<p class="center small"><b>🔑 +${r.keys} key${r.keys !== 1 ? 's' : ''}</b> <span class="muted">· ${Math.min(S.chestKeys, need)}/${need} toward your next chest</span></p>`;
}
function openResult(fresh) {
  const g = G, r = g.result || { won: g.status === 'won' }, won = g.status === 'won';
  const b = r.breakdown;
  const bd = b ? `<div class="breakdown">${b.lines.map(([k, v]) => `<div><span>${k}</span><span>+${v}</span></div>`).join('')}${b.mults.map(([k, m]) => `<div class="${m < 1 ? 'neg' : ''}"><span>${k}</span><span>×${m}</span></div>`).join('')}${b.streakBonus ? `<div><span>Streak bonus</span><span>+${b.streakBonus}</span></div>` : ''}<div><span>Coins earned</span><span>+${r.coins} 🪙</span></div></div>` : '';
  const html = `
    <p class="center muted small" style="margin-top:-6px">${g.mode === 'daily' ? 'Wordy #' + (g.day + 1) + ' · ' : ''}${DIFFS[g.diff].name} · ${g.len} letters${g.secs ? ' · ' + (g.secs >= 60 ? Math.floor(g.secs / 60) + 'm ' : '') + (g.secs % 60) + 's' : ''}</p>
    ${tilesFor(g.answer, won ? 'correct' : 'absent')}
    <p class="center small"><a href="https://www.merriam-webster.com/dictionary/${g.answer}" target="_blank" rel="noopener" style="color:var(--accent);font-weight:800">What does ${g.answer.toUpperCase()} mean? ↗</a></p>
    ${won ? `<div class="score-big">+${(r.score || 0).toLocaleString()}</div><p class="center muted small" style="margin:4px 0 0">points · solved in ${g.guesses.length}/${g.max}</p>`
          : `<p class="center" style="font-weight:800">${r.shieldUsed ? '🛡️ Your Streak Shield saved your streak!' : 'So close! Your streak resets — come back stronger.'}</p>`}
    ${bd}
    ${keyLine(r)}
    ${r.chest && !r.chestOpened ? `<div class="btn-row"><button class="btn gold" id="r-chest">🎁 Open your ${TIER[r.chest].n}</button></div>` : ''}
    <div class="btn-row">
      <button class="btn ghost" id="r-share">📤 Share</button>
      ${g.mode === 'endless' ? `<button class="btn" id="r-next">Next word ➜</button>` : `<button class="btn" id="r-endless">Play Endless ➜</button>`}
    </div>
    ${g.mode === 'daily' ? `<h3 class="center">Next Daily in</h3><div class="countdown" id="cd">${nextDailyIn()}</div>` : ''}
    <div class="btn-row"><button class="btn ghost" id="r-stats">📊 Statistics</button></div>`;
  modal(won ? '🎉 You got it!' : '😢 Out of guesses', html, () => clearInterval(cdTimer));
  clearInterval(cdTimer); if (g.mode === 'daily') cdTimer = setInterval(() => { const e = $('#cd'); if (e) e.textContent = nextDailyIn(); else clearInterval(cdTimer); }, 1000);
  const c = $('#r-chest'); if (c) c.onclick = () => { r.chestOpened = true; save(); openChest(r.chest, () => openResult(false)); };
  $('#r-share').onclick = () => share(g);
  const n = $('#r-next'); if (n) n.onclick = () => { closeModal(); S.games[gameKey('endless', g.len)] = newGame('endless', g.len); save(); loadCurrent(); };
  const e = $('#r-endless'); if (e) e.onclick = () => { closeModal(); S.settings.mode = 'endless'; save(); loadCurrent(); };
  $('#r-stats').onclick = () => openStats();
  if (fresh && r.chest && S.settings.chestAuto && c) c.click();
}
function share(g) {
  const map = { correct: S.settings.colorblind ? '🟧' : '🟩', present: S.settings.colorblind ? '🟦' : '🟨', absent: '⬛' };
  const grid = g.guesses.map(w => evaluate(w, g.answer).map(s => map[s]).join('')).join('\n');
  const head = `Wordy ${g.mode === 'daily' ? '#' + (g.day + 1) : 'Endless'} (${g.len} letters, ${DIFFS[g.diff].name}) ${g.status === 'won' ? g.guesses.length : 'X'}/${g.max}${g.hintsUsed ? ' 💡' : ''}`;
  const text = `${head}\n\n${grid}${g.result && g.result.score ? `\n\n${g.result.score} pts 🔥${S.streak}` : ''}`;
  if (navigator.share && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) navigator.share({ text }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Copied results to clipboard'), () => toast('Could not copy'));
  else toast('Sharing not supported here');
}

/* ---------------- Stats & profile ---------------- */
function collectionCount() {
  let own = 0, all = 0;
  for (const cat in CAT) { const ids = Object.keys(CAT[cat].items); all += ids.length; own += ids.filter(id => owns(cat, id)).length; }
  return { own, all };
}
function openStats(tab = 'all') {
  const lv = levelOf(S.xp), col = collectionCount();
  const agg = tab === 'all'
    ? LENGTHS.reduce((a, n) => { const s = S.stats[n]; if (s) { a.played += s.played; a.won += s.won; s.dist.forEach((v, i) => a.dist[i] += v); } return a; }, { played: 0, won: 0, dist: Array(9).fill(0) })
    : lenStats(+tab);
  const cur = tab === 'all' ? S.streak : agg.streak, best = tab === 'all' ? S.bestStreak : agg.maxStreak;
  const maxD = Math.max(1, ...agg.dist);
  const rowsN = tab === 'all' ? 8 : baseGuesses(+tab) + 1;
  const hl = G.status === 'won' && (tab === 'all' || +tab === G.len) ? G.guesses.length : -1;
  const html = `
    <div class="profile">
      <div class="ring" style="--p:${lv.pct}"><div class="ava">${S.avatar}</div></div>
      <div><div class="ptitle">${S.title}</div><div class="pmeta">Level ${lv.level} · ${lv.toNext.toLocaleString()} XP to level ${lv.level + 1}</div>
      <div class="pmeta">${S.totalScore.toLocaleString()} total points · best game ${S.bestGame.toLocaleString()}</div>
      <div class="pmeta">🪙 ${S.coins.toLocaleString()} · 💡 ${S.hintTokens} · 🛡️ ${S.shields} · 🏆 ${Object.keys(S.achievements).length}/${ACH.length} · 🎒 ${col.own}/${col.all}</div></div>
    </div>
    <h3>Statistics</h3>
    <div class="tabs" id="st-tabs">${['all', ...LENGTHS].map(t => `<button data-t="${t}" class="${String(t) === String(tab) ? 'on' : ''}">${t === 'all' ? 'All' : t + ' letters'}</button>`).join('')}</div>
    <div class="statgrid">
      <div class="stat"><b>${agg.played}</b><span>Played</span></div>
      <div class="stat"><b>${agg.played ? Math.round(agg.won / agg.played * 100) : 0}</b><span>Win %</span></div>
      <div class="stat"><b>${cur}</b><span>Streak</span></div>
      <div class="stat"><b>${best}</b><span>Best streak</span></div>
    </div>
    ${tab === 'all' ? `<div class="statgrid" style="margin-top:8px"><div class="stat"><b>${S.noHintWins}</b><span>No-hint wins</span></div><div class="stat"><b>${S.dailyStreak}</b><span>Daily streak</span></div><div class="stat"><b>${S.chestsOpened}</b><span>Chests</span></div><div class="stat"><b>${S.expertWins}</b><span>Expert wins</span></div></div>` : ''}
    <h3>Guess distribution</h3>
    <div class="dist">${Array.from({ length: rowsN }, (_, i) => i + 1).map(i => `<div class="dist-row"><span class="n">${i}</span><div class="dist-bar ${i === hl ? 'hl' : ''}" style="width:${Math.max(7, agg.dist[i] / maxD * 100)}%">${agg.dist[i]}</div></div>`).join('')}</div>
    ${S.history.length ? `<h3>Recent words</h3><div class="hist">${S.history.slice(0, 24).map(h => `<span class="${h.won ? 'w' : 'l'}" title="${h.won ? h.n + ' guesses · ' + h.sc + ' pts' : 'missed'}">${h.w}${h.h ? '💡' : ''}</span>`).join('')}</div>` : ''}
    <h3>Your avatar</h3>
    <div class="avatars" id="avatars">${S.unlocked.avatars.map(a => `<button class="${a === S.avatar ? 'on' : ''}" data-a="${a}">${a}</button>`).join('')}<button class="more" id="more-ava" title="Get more avatars">＋</button></div>
    <h3>Your title</h3>
    <div class="minis" style="justify-content:flex-start" id="titles">${S.unlocked.titles.map(t => `<button class="${t === S.title ? 'on' : ''}" data-t="${t}">${t}</button>`).join('')}</div>`;
  modal('📊 Your Profile', html);
  $('#st-tabs').onclick = e => { const b = e.target.closest('button'); if (b) keepScroll(() => openStats(b.dataset.t)); };
  $('#titles').onclick = e => { const b = e.target.closest('button'); if (b) { S.title = b.dataset.t; save(); keepScroll(() => openStats(tab)); } };
  $('#avatars').onclick = e => { const b = e.target.closest('[data-a]'); if (b) { S.avatar = b.dataset.a; save(); renderHUD(); keepScroll(() => openStats(tab)); } };
  $('#more-ava').onclick = () => openShop('avatars');
}

/* ---------------- Trophies ---------------- */
function openTrophies() {
  const got = Object.keys(S.achievements).length;
  modal('🏆 Trophy Case', `
    <p class="center muted small">${got} of ${ACH.length} trophies unlocked. Each pays out coins — some unlock exclusive avatars and titles.</p>
    <div class="grid">${ACH.map(a => { const has = S.achievements[a.id]; const bonus = a.u ? ` + ${a.u[0] === 'avatars' ? a.u[1] : '🏷️'}` : ''; return `<div class="card ${has ? 'got' : 'locked'}"><div class="ci">${has ? a.i : '🔒'}</div><div class="cn">${a.n}</div><div class="cd">${a.d}</div><div class="reward">${has ? 'Unlocked ' + new Date(has).toLocaleDateString() : '+' + a.r + ' 🪙' + bonus}</div></div>`; }).join('')}</div>`);
}

/* ---------------- Shop ---------------- */
function swatch(c) { return `<div class="swatch" style="background:${c[0]}"><i style="background:${c[1]}"></i><i style="background:${c[2]}"></i><i style="background:${c[3]}"></i></div>`; }
const USE_KEY = { themes: 'theme', skins: 'skin', keyboards: 'keyboard', effects: 'effect', fanfares: 'fanfare' };
function inUse(cat, id) { return cat === 'avatars' ? S.avatar === id : S.settings[USE_KEY[cat]] === id; }
function trophyFor(cat, id) { const a = ACH.find(x => x.u && x.u[0] === cat && x.u[1] === id); return a ? a.n : 'a trophy'; }
let shopTab = 'boosts';
function openShop(tab) {
  if (tab) shopTab = tab;
  const tabs = [['boosts', '💡 Boosts'], ...Object.keys(CAT).map(k => [k, CAT[k].label])];
  const boosts = [
    { i: '💡', n: '1 Hint', d: 'Reveal or clear letters.', buy: 'hint:1:60', p: 60 },
    { i: '💡💡💡', n: '3 Hints', d: 'A small stash.', buy: 'hint:3:160', p: 160 },
    { i: '🧠', n: '10 Hints', d: 'Best value.', buy: 'hint:10:450', p: 450 },
    { i: '🛡️', n: 'Streak Shield', d: `Saves your streak once when you lose. Hold up to ${MAX_SHIELDS}.`, buy: 'shield:1:600', p: 600, dis: S.shields >= MAX_SHIELDS },
  ];
  let grid;
  if (shopTab === 'boosts') {
    grid = boosts.map(b => `<div class="card"><div class="ci">${b.i}</div><div class="cn">${b.n}</div><div class="cd">${b.d}</div><button class="btn" data-buy="${b.buy}" ${S.coins < b.p || b.dis ? 'disabled' : ''}>${b.dis ? 'Max held' : '🪙 ' + b.p}</button></div>`).join('');
  } else {
    const items = Object.entries(CAT[shopTab].items);
    grid = items.map(([id, it]) => {
      const own = owns(shopTab, id), on = own && inUse(shopTab, id);
      const top = shopTab === 'themes' ? swatch(it.c) : `<div class="ci">${shopTab === 'avatars' ? id : it.icon}</div>`;
      const preview = (shopTab === 'fanfares' || shopTab === 'effects') ? `<button class="btn ghost mini" data-prev="${shopTab}:${id}">▶ Preview</button>` : '';
      let action;
      if (own) action = `<button class="btn ghost" data-use="${shopTab}:${id}" ${on ? 'disabled' : ''}>${on ? 'In use' : 'Use'}</button>`;
      else if (it.src === 'shop') action = `<button class="btn" data-buy="${shopTab}:${id}:${it.price}" ${S.coins < it.price ? 'disabled' : ''}>🪙 ${it.price.toLocaleString()}</button>`;
      else if (it.src === 'legendary') action = `<div class="excl leg">✨ Legendary chest only</div>`;
      else action = `<div class="excl">🏆 Trophy: ${trophyFor(shopTab, id)}</div>`;
      return `<div class="card ${on ? 'got' : ''} ${!own && it.src !== 'shop' ? 'exclusive' : ''}">${top}<div class="cn">${it.name}</div>${it.desc ? `<div class="cd">${it.desc}</div>` : ''}${preview}${action}</div>`;
    }).join('');
  }
  const col = collectionCount();
  modal('🎁 Prize Shop', `
    <p class="center"><span class="chip"><i>🪙</i><b>${S.coins.toLocaleString()}</b></span> <span class="chip"><i>💡</i><b>${S.hintTokens}</b></span> <span class="chip"><i>🛡️</i><b>${S.shields}</b></span> <span class="chip"><i>🎒</i><b>${col.own}/${col.all}</b></span></p>
    <p class="center muted small">Earn coins by winning without hints, filling chest keys and unlocking trophies.</p>
    <div class="tabs" id="shop-tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${k === shopTab ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="grid">${grid}</div>`);
  $('#modal-body').onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.tab) { shopTab = b.dataset.tab; openShop(); return; }
    if (b.dataset.prev) { const [cat, id] = b.dataset.prev.split(':'); if (cat === 'fanfares') { if (!S.settings.sound) toast('Sound is off in Settings'); else celebrate(false, id); } else confetti(140, id, true); return; }
    if (b.dataset.buy) {
      const [type, id, price] = b.dataset.buy.split(':'); const p = +price;
      if (S.coins < p) return;
      if (type === 'hint') { S.hintTokens += +id; toast(`+${id} 💡`); }
      else if (type === 'shield') { if (S.shields >= MAX_SHIELDS) return; S.shields++; toast('🛡️ Streak Shield ready'); }
      else { unlock(type, id); if (type === 'avatars') S.avatar = id; else S.settings[USE_KEY[type]] = id; toast(`${itemName(type, id)} unlocked!`); }
      S.coins -= p; S.coinsSpent += p;
      sfx.coin(); save(); applyLook(); renderHUD(); checkAchievements(null); keepScroll(() => openShop());
    } else if (b.dataset.use) {
      const [cat, id] = b.dataset.use.split(':');
      if (cat === 'avatars') S.avatar = id; else S.settings[USE_KEY[cat]] = id;
      save(); applyLook(); renderHUD(); keepScroll(() => openShop());
    }
  };
}

/* ---------------- Settings ---------------- */
function sw(id, on, label, sub = '', disabled = false) {
  return `<div class="set-row"><div class="lbl">${label}${sub ? `<small>${sub}</small>` : ''}</div><label class="switch"><input type="checkbox" data-set="${id}" ${on ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span></span></label></div>`;
}
function minis(id, opts, cur, label, sub = '') {
  return `<div class="set-row"><div class="lbl">${label}${sub ? `<small>${sub}</small>` : ''}</div><div class="minis">${opts.map(([v, l, dis]) => `<button data-mini="${id}" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}" ${dis ? 'disabled title="Locked — get it in the shop or from chests"' : ''}>${l}</button>`).join('')}</div></div>`;
}
const catOpts = cat => Object.entries(CAT[cat].items).map(([id, it]) => [id, `${it.icon || ''} ${it.name}`, !owns(cat, id)]);
function openSettings() {
  const s = S.settings, forcedHard = DIFFS[s.difficulty].hard;
  const html = `
    <h3>Game &amp; complexity</h3>
    <div class="diffs">${Object.entries(DIFFS).map(([k, d]) => `<button class="diff ${s.difficulty === k ? 'on' : ''}" data-diff="${k}"><b>${d.name}</b><small>${d.desc}</small></button>`).join('')}</div>
    ${minis('length', LENGTHS.map(n => [n, n]), s.length, 'Word length', 'Longer words = more points.')}
    ${sw('hardMode', forcedHard || s.hardMode, 'Hard rules', forcedHard ? 'Always on for this difficulty.' : 'Revealed letters must be used. ×1.25 points.', forcedHard)}
    ${sw('showHints', s.showHints, 'Show hint buttons', 'Reveals: after 2 guesses, limited per game, never in the Daily. Clears: after 1 guess, 2 per game.')}

    <h3>Look &amp; feel</h3>
    <div class="theme-grid">${Object.entries(CAT.themes.items).map(([t, it]) => { const own = owns('themes', t); return `<button class="theme-opt ${s.theme === t ? 'on' : ''} ${own ? '' : 'locked'}" data-theme-pick="${t}">${swatch(it.c)}${it.name}${own ? '' : `<span class="lock">🔒</span>`}</button>`; }).join('')}</div>
    ${minis('shape', [['rounded', 'Rounded'], ['square', 'Square'], ['circle', 'Circle']], s.shape, 'Tile shape')}
    ${minis('skin', catOpts('skins'), s.skin, 'Tile style', 'Unlock more in the shop or from chests.')}
    ${minis('keyboard', catOpts('keyboards'), s.keyboard, 'Keyboard style')}
    ${sw('colorblind', s.colorblind, 'High-contrast colours', 'Orange and blue, for colour-blind players.')}
    ${sw('largeText', s.largeText, 'Larger text')}
    ${sw('motion', s.motion, 'Animations', 'Tile flips, bounces and background motion.')}
    ${sw('haptics', s.haptics, 'Vibration', 'On supported phones.')}

    <h3>Sound</h3>
    ${sw('sound', s.sound, 'Sound', 'Turn all game sounds on or off.')}
    <div class="set-row"><div class="lbl">Volume</div><input type="range" class="vol" min="0" max="100" step="5" value="${s.volume}" data-vol ${s.sound ? '' : 'disabled'}></div>
    ${sw('winSound', s.winSound, 'Celebration sound', 'Plays your win sound when you solve a word.', !s.sound)}
    ${minis('fanfare', catOpts('fanfares'), s.fanfare, 'Win sound')}
    ${sw('keySounds', s.keySounds, 'Key clicks', 'A soft tap when you type.', !s.sound)}
    <div class="btn-row" style="margin-top:6px"><button class="btn ghost" id="test-win" ${s.sound ? '' : 'disabled'}>🔊 Play my win sound</button></div>

    <h3>Prizes</h3>
    ${sw('chests', s.chests, 'Prize chests', 'Earn 🔑 keys from wins without letter reveals. Fill the meter to get a chest.')}
    ${minis('chestFreq', [['standard', '5 keys'], ['rare', '8 keys']], s.chestFreq, 'Keys per chest', 'Faster, harder and Daily wins earn extra keys.')}
    ${sw('chestAuto', s.chestAuto, 'Auto-open chests', 'Skip the tap-to-open moment.')}
    ${sw('confetti', s.confetti, 'Win effects', 'Show your celebration effect when you win.')}
    ${minis('effect', catOpts('effects'), s.effect, 'Win effect')}
    ${sw('trophyAlerts', s.trophyAlerts, 'Trophy pop-ups')}

    <h3>Scores &amp; data</h3>
    <p class="small muted">Progress is saved in this browser on this device. Use a save code to move it to another device. Save codes are locked — edited codes won't load.</p>
    <div class="btn-row"><button class="btn ghost" id="exp">📤 Copy save code</button><button class="btn ghost" id="imp">📥 Load save code</button></div>
    <div class="btn-row"><button class="btn danger" id="reset-scores">Reset scores &amp; stats</button></div>
    <div class="btn-row"><button class="btn ghost" id="reset-all" style="color:#f87171">Erase everything</button></div>
    <p class="small muted center" style="margin-top:16px">Wordy · ${TOTAL_WORDS.toLocaleString()} words · v2.0</p>`;
  modal('⚙️ Settings', html);
  const body = $('#modal-body');
  body.onchange = e => {
    const k = e.target.dataset.set; if (!k) return;
    S.settings[k] = e.target.checked; save(); applyLook();
    if (k === 'hardMode') loadCurrentQuiet(); else renderHUD();
    if (k === 'sound' || k === 'chests') { keepScroll(openSettings); if (k === 'sound' && S.settings.sound) sfx.coin(); }
  };
  body.oninput = e => { if (e.target.dataset.vol !== undefined) { S.settings.volume = +e.target.value; save(); } };
  body.onclick = e => {
    if (e.target.id === 'test-win') { celebrate(false); return; }
    const d = e.target.closest('[data-diff]');
    if (d) { S.settings.difficulty = d.dataset.diff; save(); keepScroll(openSettings); loadCurrentQuiet(); return; }
    const m = e.target.closest('[data-mini]');
    if (m && !m.disabled) {
      const k = m.dataset.mini; S.settings[k] = k === 'length' ? +m.dataset.v : m.dataset.v; save(); applyLook();
      keepScroll(openSettings);
      if (k === 'length') loadCurrentQuiet(); else { renderBoard(); renderHUD(); }
      if (k === 'fanfare') celebrate(false);
      if (k === 'effect') confetti(120, undefined, true);
      return;
    }
    const t = e.target.closest('[data-theme-pick]');
    if (t) {
      const id = t.dataset.themePick, it = CAT.themes.items[id];
      if (owns('themes', id)) { S.settings.theme = id; save(); applyLook(); keepScroll(openSettings); }
      else toast(it.src === 'shop' ? `Unlock ${it.name} in the shop (🪙 ${it.price}) or win it from a chest!` : `${it.name} only comes from Legendary chest prizes ✨`, 2600);
      return;
    }
    if (e.target.id === 'exp') {
      const { games, ...rest } = S; const d = pack(rest); const code = btoa(unescape(encodeURIComponent(JSON.stringify({ d, s: sign(d) }))));
      modal('📤 Save code', `<p class="small muted">Copy this code, then paste it into “Load save code” on your other device.</p><textarea class="code" readonly id="code">${code}</textarea><div class="btn-row"><button class="btn" id="cp">Copy</button></div>`, openSettings);
      $('#cp').onclick = () => { const ta = $('#code'); ta.select(); (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => toast('Copied!'), () => { document.execCommand('copy'); toast('Copied!'); }); };
    }
    if (e.target.id === 'imp') {
      modal('📥 Load save code', `<p class="small muted">Paste a save code. This replaces the progress on this device.</p><textarea class="code" id="code" placeholder="Paste code here"></textarea><div class="btn-row"><button class="btn" id="ld">Load</button></div>`, openSettings);
      $('#ld').onclick = () => {
        try {
          const w = JSON.parse(decodeURIComponent(escape(atob($('#code').value.trim()))));
          if (!w || typeof w.d !== 'string' || sign(w.d) !== w.s) throw 0;
          const p = unpack(w.d); p.games = {};
          const d = pack(p); localStorage.setItem(SAVE_KEY, JSON.stringify({ d, s: sign(d) }));
          load(); onClose = null; closeModal(); loadCurrent(); toast('Save loaded!');
        } catch (err) { toast('That code didn’t work — it may have been changed', 2400); }
      };
    }
    if (e.target.id === 'reset-scores') confirmBox('Reset scores?', 'This clears your points, level, streaks, statistics, history and trophies. Your coins, hints, unlocked items and settings are kept.', 'Reset scores', () => {
      Object.assign(S, { xp: 0, totalScore: 0, bestGame: 0, totalPlayed: 0, totalWins: 0, streak: 0, bestStreak: 0, noHintWins: 0, dailyWins: 0, dailyStreak: 0, lastDailyWinDay: null,
        expertWins: 0, eightWins: 0, lossRun: 0, legendaries: 0, chestsOpened: 0, goldChests: 0, shieldsUsed: 0, coinsSpent: 0, chestKeys: 0, wonLens: [], stats: {}, history: [], achievements: {}, games: {} });
      S.unlocked.titles = ['Rookie']; S.title = 'Rookie'; save(); loadCurrent(); toast('Scores reset');
    });
    if (e.target.id === 'reset-all') confirmBox('Erase everything?', 'This wipes <b>all</b> progress: scores, coins, hints, unlocked items and settings. It can’t be undone.', 'Erase everything', () => {
      try { localStorage.removeItem(SAVE_KEY); } catch (err) {}
      load(); S.seenHelp = true; save(); loadCurrent(); toast('Fresh start!');
    });
  };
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
      <li>Points grow with word length, fewer guesses, harder difficulty and your win streak. Wins pay <b>coins 🪙</b> and <b>XP ⭐</b>.</li>
      <li>Wins without letter reveals earn <b>🔑 keys</b>. Fill the key meter for a <b>prize chest</b> — Bronze, Silver or Gold, with Common to Legendary prizes.</li>
      <li>Collect themes, tile styles, keyboards, win effects, win sounds, avatars and titles. Some only come from Legendary prizes or trophies.</li>
      <li><b>${ACH.length} trophies 🏆</b> pay coins, and some unlock exclusive avatars and titles.</li>
      <li>A <b>🛡️ Streak Shield</b> saves your streak once when you lose.</li>
    </ul>
    <h3>Hints</h3>
    <ul class="help-list">
      <li><b>🧹 Clear 3 keys</b> (1 💡): after your first guess, up to 2 per game. Score ×0.85 each.</li>
      <li><b>💡 Reveal a letter</b> (2 💡, then 3 💡): after your second guess, 1 per game (2 for 7–8 letters). Never the last 2 letters, never in the Daily. Halves your score, cancels the streak bonus and earns no chest keys.</li>
    </ul>
    <p class="small muted">Change difficulty, look, sounds, prizes and reset your score in ⚙️ Settings.</p>
    <div class="btn-row"><button class="btn" id="help-go">Let’s play!</button></div>`);
  $('#help-go').onclick = closeModal;
  if (!S.seenHelp) { S.seenHelp = true; save(); }
}
function whatsNew() {
  modal('✨ Wordy 2.0', `
    <ul class="help-list">
      <li><b>Hints are tougher:</b> reveals come after 2 guesses, are limited per game, cost more and halve your score. No reveals in the Daily.</li>
      <li><b>Chest keys 🔑:</b> earn keys from clean wins and fill the meter for Bronze, Silver or Gold chests.</li>
      <li><b>New unlocks:</b> 6 themes, 4 tile styles, keyboard styles, win effects, win sounds, ${Object.keys(CAT.avatars.items).length} avatars, titles and Streak Shields.</li>
      <li><b>${ACH.length} trophies</b>, with exclusive rewards.</li>
    </ul>
    <div class="btn-row"><button class="btn" id="wn-ok">Let's go!</button></div>`);
  $('#wn-ok').onclick = closeModal;
  S.seenV2 = true; save();
}

/* ---------------- Win effects ---------------- */
const cv = $('#confetti'), cx = cv.getContext('2d'); let parts = [], raf = 0;
const EMOJI = ['🎉', '⭐', '💎', '🔥', '🏆', '✨', '🥳', '🎈'];
function confetti(n = 150, effect = S.settings.effect, force = false) {
  if (!S.settings.motion && !force) return;
  cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
  const cs = getComputedStyle(document.body), cols = ['--correct', '--present', '--accent', '--accent2'].map(v => cs.getPropertyValue(v).trim()).concat(['#ffffff', '#f472b6']);
  if (effect === 'fireworks') {
    for (let b = 0; b < 7; b++) setTimeout(() => {
      const x = innerWidth * (0.15 + Math.random() * 0.7), y = innerHeight * (0.15 + Math.random() * 0.35), c = pick(['#ff4d6d', '#ffd60a', '#4cc9f0', '#80ffdb', '#c77dff', '#ffffff']);
      for (let i = 0; i < 70; i++) { const a = Math.PI * 2 * i / 70, sp = 2 + Math.random() * 4.5; parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 2.2, c, a: 0, va: 0, life: 0, max: 80 + Math.random() * 30, shape: 'spark', g: 0.06, drag: 0.97 }); }
      tone(120 + Math.random() * 60, 0.4, 'sine', 0.05); noise(0, .3, .12, 600, 'lowpass');
      if (!raf) raf = requestAnimationFrame(tick);
    }, b * 330);
    return;
  }
  const fromTop = effect === 'coins' || effect === 'hearts' || effect === 'stars';
  for (let i = 0; i < n; i++) {
    const p = { r: Math.random() * 6 + 4, c: pick(cols), a: Math.random() * 6, va: (Math.random() - .5) * .3, life: 0, max: 230, shape: effect, g: 0.32, drag: 0.99 };
    if (fromTop) Object.assign(p, { x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.6, vx: (Math.random() - .5) * 2, vy: Math.random() * 2 + 1, g: effect === 'hearts' ? 0.03 : 0.12, max: 320 });
    else Object.assign(p, { x: innerWidth / 2 + (Math.random() - .5) * 120, y: innerHeight * 0.42, vx: (Math.random() - .5) * 15, vy: -Math.random() * 15 - 4 });
    if (effect === 'coins') { p.c = '#fbbf24'; p.r = 9 + Math.random() * 5; }
    if (effect === 'hearts') { p.c = pick(['#ff4d6d', '#ff8fab', '#f72585', '#ffb3c6']); p.r = 8 + Math.random() * 7; }
    if (effect === 'stars') { p.c = pick(['#ffd60a', '#ffffff', '#ffe066', '#fff3b0']); p.r = 7 + Math.random() * 7; }
    if (effect === 'emoji') { p.e = pick(EMOJI); p.r = 9 + Math.random() * 6; }
    parts.push(p);
  }
  if (!raf) raf = requestAnimationFrame(tick);
}
function drawStar(r) { cx.beginPath(); for (let i = 0; i < 10; i++) { const rad = i % 2 ? r * 0.45 : r, a = Math.PI / 5 * i - Math.PI / 2; cx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } cx.closePath(); cx.fill(); }
function drawHeart(r) { cx.beginPath(); cx.moveTo(0, r * 0.35); cx.bezierCurveTo(-r * 1.1, -r * 0.4, -r * 0.45, -r * 1.1, 0, -r * 0.45); cx.bezierCurveTo(r * 0.45, -r * 1.1, r * 1.1, -r * 0.4, 0, r * 0.35); cx.fill(); }
function tick() {
  const d = devicePixelRatio; cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter(p => p.life < p.max && p.y < innerHeight + 40);
  for (const p of parts) {
    p.life++; p.vy += p.g; p.vx *= p.drag; p.vy *= p.shape === 'spark' ? p.drag : 1; p.x += p.vx; p.y += p.vy; p.a += p.va;
    cx.save(); cx.translate(p.x, p.y); cx.rotate(p.shape === 'hearts' ? Math.sin(p.life / 12) * 0.3 : p.a);
    cx.globalAlpha = Math.min(1, (p.max - p.life) / 40); cx.fillStyle = p.c;
    switch (p.shape) {
      case 'spark': cx.shadowColor = p.c; cx.shadowBlur = 8; cx.beginPath(); cx.arc(0, 0, p.r, 0, 7); cx.fill(); break;
      case 'stars': drawStar(p.r); break;
      case 'hearts': drawHeart(p.r); break;
      case 'coins': cx.scale(Math.abs(Math.cos(p.life / 6)) + 0.15, 1); cx.beginPath(); cx.arc(0, 0, p.r, 0, 7); cx.fill(); cx.fillStyle = '#fde68a'; cx.beginPath(); cx.arc(-p.r * .25, -p.r * .25, p.r * .45, 0, 7); cx.fill(); cx.strokeStyle = '#b45309'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(0, 0, p.r, 0, 7); cx.stroke(); break;
      case 'emoji': cx.font = `${p.r * 2.4}px serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(p.e, 0, 0); break;
      default: cx.fillRect(-p.r / 2, -p.r / 3, p.r, p.r * .66);
    }
    cx.restore();
  }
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
$('#btn-shop').onclick = () => openShop();
$('#btn-settings').onclick = openSettings;
$('#chip-coins').onclick = () => openShop(); $('#chip-hints').onclick = () => openShop('boosts'); $('#chip-shield').onclick = () => openShop('boosts');
$('#chip-level').onclick = () => openStats();
$('#chip-keys').onclick = () => toast(`🔑 ${Math.min(S.chestKeys, KEYS_NEEDED[S.settings.chestFreq])}/${KEYS_NEEDED[S.settings.chestFreq]} keys. Win without reveals to earn keys — faster, harder and Daily wins earn more.`, 3200);
addEventListener('resize', sizeBoard);
document.addEventListener('visibilitychange', () => { if (!document.hidden && G && G.mode === 'daily' && G.day !== dayNumber() && $('#modal-back').hidden) loadCurrent(); });

const hadSave = (() => { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } })();
load(); loadCurrent();
if (tampered) setTimeout(() => toast('⚠️ Save data was changed outside the game, so coins and hints were reset.', 4200), 600);
if (!S.seenHelp) setTimeout(openHelp, 400);
else if (hadSave && !S.seenV2) setTimeout(whatsNew, 500);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
