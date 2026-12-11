# Aidan ♥ Olivia

Our little shared website: quick feelings (50 to pick from), a daily "what happened" timeline,
wish lists of movies/shows/games for each other, and our photos.

## How it works
- **This repo, `We_Website` (public),** holds only the website: `index.html` and `couple-api.js`. Nothing personal is in it.
- **`We_Website_Data` (private)** holds the photos and `data/state.json` (all our posts).
- The website talks to GitHub's API with a **secret key** (a fine-grained token that can only read and
  write the private data repo). Without the key, the site shows only the lock screen.
- The key is pasted once per phone/laptop and remembered there. "Lock this device" at the bottom forgets it.
- The site checks for new posts every 30 seconds while it's open.

## Setup
1. Make the secret key: GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
   - Name: `We_Website`. Expiration: the longest you're comfortable with (you'll make a new one when it expires).
   - Repository access: **Only select repositories** → `We_Website_Data`.
   - Permissions → Repository permissions → **Contents: Read and write**. Nothing else.
   - Generate, copy it, and send it to Olivia privately. Don't put it in any file or repo.
2. Turn on GitHub Pages for this repo: **Settings → Pages → Deploy from a branch → main → / (root) → Save**.
3. Open `https://aidangaston01.github.io/We_Website/`, tap your name, paste the key, and you're in.

Want to look around without the key? Add `?demo` to the address: it runs with data saved only in that browser.

## Changing things
- Data repo name: `DATA_REPO` at the top of `couple-api.js`.
- Names, colors and the 50 feelings: top of the script in `index.html`.
