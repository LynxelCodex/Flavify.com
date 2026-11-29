# Flavify PC Desktop — Windows `.exe` & Transparent 3D Game Lyrics Overlay

Run Flavify as a native Windows desktop app with a **pure transparent, click-through 3D lyrics overlay** that floats directly over PC games.

## Option 1 — Easiest: Build `.exe` Free on GitHub Actions
1. Push the contents of this zip to your GitHub repository.
2. Open **Actions → Build Flavify Windows Installer (.exe)** → click **Run workflow**.
3. Wait ~3 minutes, then download **`Flavify-Windows-Installer`** (`.exe`) from the run's **Artifacts** and install it on Windows.

## Option 2 — Run or Build Locally on Windows
1. Install [Node.js](https://nodejs.org) (v18+).
2. Open a terminal in this folder and run:
   ```bash
   npm install
   npm start
   ```
3. To build a standalone Windows `.exe` installer locally (`dist/`):
   ```bash
   npm run build:win
   ```

## Using the 3D Game Overlay
Set your PC game to **Borderless Windowed** mode, then use these global hotkeys from inside any game:
| Shortcut | Action |
|---|---|
| `Ctrl + Shift + L` | Show / Hide 3D Game Lyrics Overlay |
| `Ctrl + Shift + K` | Toggle Move Mode (drag overlay anywhere, press again to lock click-through) |
| `Ctrl + Shift + Space` | Play / Pause |
| `Ctrl + Shift + →` | Next Track |
| `Ctrl + Shift + ←` | Previous Track |
