# Flavify (Spopyfly.Web)

**Your Music, Your Vibe** — A lightweight, installable Filipino OPM music streaming PWA powered by YouTube.

## Project Structure
```
├── index.html                    # Clean app shell
├── styles/main.css               # 9 themes, dark-glass UI & responsive layout
├── js/
│   ├── config.js                 # Catalog defaults, Daily Hugot & helpers
│   └── app.js                    # Player, Queue, Song Radio, Lyrics, Playlists & Cloud Sync
├── catalog.json                  # External 60-track OPM catalog (edit to add songs)
├── icons/                        # PNG (192/512) & SVG PWA icons
├── manifest.json                 # PWA manifest with maskable icons
├── sw.js                         # Clean offline shell Service Worker (flavify-v5)
└── worker/youtube-search-proxy.js # Optional cached Cloudflare Worker for YouTube search
```

## Features
- **Music Playback:** YouTube IFrame streaming, real Up Next queue with reordering, Song Radio smart mixes, floating draggable S/M/L mini-video, playback speed (`0.5×–2×`), sleep timer (including End of Track), and Media Session lock-screen controls.
- **Lyrics:** Synchronized & plain lyrics via LRCLIB with tap-to-seek.
- **Playlists & Sharing:** Create, rename, and delete custom playlists; share via `#playlist=...` URL links; export/import library JSON backups.
- **9 Themes & Mobile Gestures:** Persistent themes, swipe left/right on the player bar to skip, swipe down on Now Playing to close.

## Optional: Supabase Cloud Sync Setup
1. Create a free project at [supabase.com](https://supabase.com) and run this SQL in the SQL Editor:
   ```sql
   create table if not exists flavify_profiles (
     id text primary key,
     data jsonb not null,
     updated_at timestamptz default now()
   );
   alter table flavify_profiles enable row level security;
   create policy "Public sync by profile id" on flavify_profiles
     for all using (true) with check (true);
   ```
2. Open **Library → Cloud Sync** in Flavify and paste your Project URL, Anon Key, and a Sync ID.

## Optional: Deploy YouTube Search Proxy
1. Deploy `worker/youtube-search-proxy.js` to Cloudflare Workers (`wrangler deploy`).
2. Add your YouTube Data API v3 key: `wrangler secret put YT_API_KEY`.
3. Paste the Worker URL into **Audio & Settings → Custom YouTube Search Proxy URL**.
