# Fireteam Rush (single player)

A cartoon World War 2 shooter for phones. This is the single-player version: no accounts, no online play, and it plays fully offline. Progress is saved on the phone.

- **Play in a browser:** https://steiner007.github.io/fireteam-rush-solo/ (works once the repo is public and GitHub Pages is on, see below)
- **Privacy policy:** `docs/privacy.html` (online at https://steiner007.github.io/fireteam-rush-solo/privacy.html)
- **Support page:** `docs/support.html`

## What's in here

| Folder / file | What it is |
| --- | --- |
| `src/` | Game source. `build.sh` joins it into `docs/game.js` and `docs/r3d.js`. |
| `docs/` | The finished web game (this is what GitHub Pages serves and what goes inside the iPhone app). |
| `ios/` | The Xcode project for the iPhone app (made with Capacitor 9). |
| `capacitor.config.json` | App name **Fireteam Rush**, bundle ID **com.steiner007.fireteamrush**. |

## Your steps to put it on the App Store

1. **Turn on the web version (1 minute; the App Store needs its privacy page link).** On GitHub, open this repo > Settings > General > Danger Zone > Change visibility > Public. Then Settings > Pages > Source: **Deploy from a branch**, Branch: **main**, folder: **/docs** > Save. The game and privacy page go live at the links above in a minute or two. You need the privacy page link for the App Store listing.
2. **Join the Apple Developer Program:** https://developer.apple.com/programs/enroll/ ($99 a year, enroll as an individual with your Apple ID, two-factor on). Approval can take a day or two.
3. **Install Xcode (one time):** get **Xcode** from the Mac App Store, open it once and let it install its parts. Apple needs Xcode 26 or newer, which needs macOS 15.6 or newer.
4. **Run the setup script.** Open Terminal and paste:
   ```sh
   curl -fsSL https://raw.githubusercontent.com/Steiner007/fireteam-rush-solo/main/setup-mac.sh | bash
   ```
   It gets Node.js 24 just for this project, downloads the project to `~/Developer/fireteam-rush-solo`, builds it and opens it in Xcode. (This link works once the repo is public. While it's private, download `setup-mac.sh` from the repo page and run `bash ~/Downloads/setup-mac.sh`; git will ask you to sign in to GitHub.)
5. **Sign it.** In Xcode click **App** (top of the left list) > **Signing & Capabilities** > tick **Automatically manage signing** > Team: pick your Apple Developer account. If Xcode says the bundle ID is taken, change it (for example `com.yourname.fireteamrush`).
6. **Try it on your iPhone.** Plug the phone in, pick it at the top of Xcode, press ▶. (First time: on the phone, allow Developer Mode in Settings > Privacy & Security.)
7. **Make the App Store listing.** Everything to paste is in `store/listing.md`, and the screenshots are in `store/screenshots/`. At https://appstoreconnect.apple.com > Apps > + > New App: platform iOS, name Fireteam Rush, the same bundle ID, SKU `fireteamrush1`.
   - Category: Games > Action. Age rating questionnaire: cartoon/fantasy violence (frequent), no other content. That usually comes out as 12+ or 9+.
   - Privacy: "Data Not Collected". Privacy policy URL: the privacy page link above.
   - Screenshots: the 7 ready-made 1320 x 2868 PNGs in `store/screenshots/`.
   - Description, keywords, support URL (the support page link).
8. **Upload.** In Xcode: pick **Any iOS Device (arm64)** at the top > Product > **Archive** > **Distribute App** > App Store Connect > Upload.
9. **Submit.** Back in App Store Connect, pick the uploaded build, answer the export compliance question (the app already says it uses no non-exempt encryption), and press **Add for Review** > **Submit**. Apple usually reviews within a few days.

## Updating the game later

Change files in `src/`, then run `sh build.sh` (web) and `npx cap sync ios` (app). In Xcode raise the version (App > General > Version 1.1, Build 2), Archive and upload again.

## Notes

- Saves: in the app they're kept in the app's own storage (Capacitor Preferences) as well as web storage, so iOS can't wipe progress. On the web they live in the browser's storage.
- The web version caches every file on first visit (`docs/sw.js`) and then plays offline.
- Licenses for the 3D library (three.js, MIT) and the fonts (SIL Open Font License) are in `docs/licenses/`.
