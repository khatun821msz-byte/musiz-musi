# Musiz Musi

Offline music player with **Muzi**: pick songs and set how many times each one plays (e.g. song 1 → 3×, song 2 → 2×, song 5 → 1×). Muzi plays them in order and moves on by itself.

## Start it
- **On this PC:** double-click `Start Musiz Musi.bat` (needs Python). It opens http://localhost:8765 in your browser.
  In Chrome/Edge, click the install icon in the address bar to get it as an app with its own window.
- **On a phone:** the folder has to be hosted on an https site (for example GitHub Pages or Netlify). Open that link in Chrome and choose "Add to Home screen" / "Install app".

## Adding music
- **Add folder** (Chrome/Edge on PC): links the folder and rescans it on startup. Nothing is copied.
- **Add files / Add folder on phones:** the songs are copied into the app's storage so they play offline.
- Drag and drop files or folders onto the window.

Shortcuts: Space play/pause · ←/→ seek · N/P next/previous · M Muzi · F favourite · / search

## Android app
- Install file: `Musiz-Musi.apk` (copy to your phone, open it, allow "Install unknown apps" for your file manager once).
- First launch asks for music permission, then scans the whole phone for songs automatically (no copying).
- Plays in the background with notification, lock-screen and Bluetooth/headphone controls; pauses when headphones unplug or a call comes in.
- Rebuild after changing the web code: `python android/build.py` (uses the JDK + Android SDK in `D:\dev-tools`).
- Keep `android/musiz-release.keystore` and `android/keystore.properties`: updates must be signed with the same key or Android refuses to install them over the old version.

## Downloader (links → offline songs and videos)

Tap the **download icon** at the top of the app.

1. **On your PC**, double-click **Start PC Downloader.bat**. A black window and a page with an **8-letter code** open. Keep the window open while you download.
2. **On your phone**, open Musiz Musi → download icon → **Connect PC**, and type the code once.
3. Paste a link (or open a site from the icons), choose **Audio** or **Video**, and tap **Download**.

The PC downloads the file with yt-dlp and sends it to the phone, which keeps it for offline play. A copy also stays on the PC in `D:\Musiz Musi Downloads`.

- **Android app:** the site icons open an in-app browser with a **Download** button. You can also use **Share → Musiz Musi** from the YouTube or Instagram app.
- **iPhone app (.ipa):** the site icons open an in-app browser with a **Download** button.
- **iPhone Safari version:** the site icons open Safari. Copy the link (Share → Copy link), come back and tap **Paste**.
- **Videos** play inside the player. When you lock the phone, the sound keeps playing like a song.
- **Instagram / private videos:** if a site says you must log in, export your browser cookies to `helper\cookies.txt` (with a "Get cookies.txt" browser extension) and restart the PC Downloader.
- **Connection:** on the same home Wi-Fi the phone talks to the PC directly. The phone finds the PC's current address through a small relay (ntfy.sh), using a channel name made from your code; only the PC's address is shared, never your files. The iPhone Safari version needs a secure (https) link. The PC Downloader creates one automatically when Cloudflare's free `cloudflared` tool is installed (`D:\dev-tools\cloudflared\`). That link also works away from home.

Only download things you have the right to keep, such as your own uploads or free and royalty-free content.
