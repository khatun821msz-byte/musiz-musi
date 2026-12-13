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
