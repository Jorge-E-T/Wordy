# Wordy

A word-guessing game in the style of Wordle, with 114,000+ valid words, 4–8 letter modes, daily puzzles, endless play, scores, levels, trophies, prize chests and a prize shop. It works in any modern browser on PC and phone, and can be installed to a phone's home screen.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `style.css` | All styling and the 12 themes |
| `app.js` | Game logic, scoring, prizes, settings and saving |
| `words.js` | Word lists (114,174 valid guesses; 13,237 common words used as answers) |
| `manifest.json`, `sw.js`, `icons/` | Lets phones install it as an app and play offline |

## Put it on GitHub Pages

1. Copy all the files (keep the `icons` folder) into the root of your repo and push.
2. On GitHub, open the repo → **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, pick `main` and `/ (root)`, then **Save**.
4. After a minute the game is live at `https://<your-username>.github.io/<repo-name>/`.

On a phone, open that link and choose **Add to Home Screen** (Safari share menu, or the Chrome menu) to install it like an app with the Wordy icon. The icons are in `icons/`: `apple-touch-icon.png` (iPhone), `icon-192.png` and `icon-512.png` (Android), `icon-maskable-512.png` (Android adaptive shapes) and `icon.svg` (browser tab).

To try it on your computer before pushing, run `python3 -m http.server` in this folder and open http://localhost:8000. Opening `index.html` directly also works.

## How it plays

- **Daily**: one puzzle per word length each day, the same for everyone. Scores ×1.5.
- **Endless**: unlimited random words. The game remembers the last 1,500 words you've played and won't repeat them. To change this, edit `NO_REPEAT` near the top of `app.js`.
- **Word length**: 4, 5, 6, 7 or 8 letters.
- **Difficulty**: Relaxed, Normal, Hard (found letters must be reused) or Expert (one fewer guess, no hints).

## Scoring and prizes

- **Points** come from word length, guesses left, difficulty, the Daily bonus (×1.5), a no-hint bonus (×1.2) and your win streak. A win pays coins (points ÷ 15) and XP.
- **Chest keys 🔑**: a win without letter reveals earns 1 key. You get +1 for solving in half your guesses or fewer, +1 for a Daily win and +1 with hard rules on. Fill the meter (5 keys, or 8 on the "rare" setting) to get a chest.
- **Chest tiers**: Bronze, Silver (hard rules, Daily, or a fast solve) and Gold (Expert, or solved in 2 with no hints). Better tiers improve the odds of Rare, Epic and Legendary prizes.
- **Unlockables** (65 items):
  - 18 themes
  - 9 tile styles
  - 5 keyboard styles
  - 6 win effects
  - 5 win sounds
  - 22 avatars
  - titles
  - Streak Shields 🛡️, which save your streak once when you lose (hold up to 3)
- Some items can only be won: Royal theme, Holo tiles, Fireworks, Royal Herald and the Crown avatar come only from Legendary prizes. Six avatars and several titles are trophy rewards.
- **37 trophies** pay coins, and some unlock exclusive items.
- Level-ups pay 20 × level coins. Every 5th level also gives a hint token.

## Hints (limited on purpose)

- **🧹 Clear 3 keys**: costs 1 💡. Allowed after your first guess, 2 per game. Each use multiplies your score by 0.85.
- **💡 Reveal a letter**: costs 2 💡, then 3 💡. Allowed after your second guess, 1 per game (2 for 7–8 letter words).
  - It never reveals the last 2 unknown letters, and it's not available in the Daily.
  - Each reveal halves your score, cancels the streak bonus and earns no chest keys.
- New players start with 30 coins and 1 hint token. In the shop, hints cost 60 coins each, or 450 for 10.

## Cheat protection

- Saves are signed. If the saved data is edited by hand, the next load resets coins, hints, shields and keys to zero.
- Save codes for moving between devices are signed too, so edited codes won't load.
- Answers are scrambled in storage.
- This is a browser game with no server, so someone who reads the code could still get around these checks. They do stop casual editing.

## Settings

- **Game**: difficulty, word length, hard rules and the hint buttons.
- **Look**: theme, tile shape, tile style, keyboard style, high-contrast (colour-blind) colours, larger text and animations.
- **Sound**: sound on or off, volume, celebration fanfare on or off, key clicks on or off, your win sound, and a button to preview it.
- **Feel**: phone vibration.
- **Prizes**: chests on or off, keys per chest (5 or 8), auto-open, trophy pop-ups, and your win effect.
- **Data**: copy or load a save code to move progress between devices, reset scores and stats (coins and unlocks are kept), or erase everything.

## Saving

Progress is saved automatically in the browser's local storage, so it carries over between sessions on the same device and browser. Use the save code in Settings to move it to another device.

## Changing the words

`words.js` holds one entry per word length. `a` is the answer pool and `v` is every valid guess. Each is a string of same-length words joined together with no separators.
