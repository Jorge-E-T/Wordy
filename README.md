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

On a phone, open that link and choose **Add to Home Screen** (Safari share menu, or the Chrome menu) to install it like an app.

To try it on your computer before pushing, run `python3 -m http.server` in this folder and open http://localhost:8000. Opening `index.html` directly also works.

## How it plays

- **Daily**: one puzzle per word length each day, the same for everyone. Scores ×1.5.
- **Endless**: unlimited random words.
- **Word length**: 4, 5, 6, 7 or 8 letters.
- **Difficulty**: Relaxed, Normal, Hard (found letters must be reused) or Expert (one fewer guess, no hints).

## Scoring and prizes

- Points come from word length, guesses left, difficulty, the Daily bonus, a no-hint bonus and your win streak.
- Wins give coins and XP. Leveling up gives bonus coins, a hint token and new titles.
- Prize chests can be Common, Rare, Epic or Legendary. They hold coins, hints, themes, tile styles and titles. Solving in fewer guesses improves the odds.
- There are 20 trophies, and each one pays out coins.
- The Prize Shop sells hint tokens, 12 themes and 5 tile styles for coins.

## Settings

- **Game**: difficulty, word length, hard rules and the hint buttons.
- **Look**: theme, tile shape, tile style, high-contrast (colour-blind) colours, larger text and animations.
- **Sound**: sound on or off, volume, celebration fanfare on or off, key clicks on or off, and a button to preview the celebration sound.
- **Feel**: phone vibration.
- **Prizes**: chests on or off, how often you get a chest, auto-open, trophy pop-ups and confetti.
- **Data**: copy or load a save code to move progress between devices, reset scores and stats (coins and unlocks are kept), or erase everything.

## Saving

Progress is saved automatically in the browser's local storage, so it carries over between sessions on the same device and browser. Use the save code in Settings to move it to another device.

## Changing the words

`words.js` holds one entry per word length. `a` is the answer pool and `v` is every valid guess. Each is a string of same-length words joined together with no separators.
