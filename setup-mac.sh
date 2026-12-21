#!/bin/bash
# Fireteam Rush: get the iPhone project ready on a Mac and open it in Xcode.
# Safe to run again; it updates the project if it's already there.
set -e
DIR="$HOME/Developer/fireteam-rush-solo"
NODE_DIR="$HOME/.fireteam-node"
echo "== Fireteam Rush Mac setup =="

# 1. macOS and Xcode
MAC=$(sw_vers -productVersion); echo "macOS $MAC"
if [ ! -d /Applications/Xcode.app ]; then
  echo "Xcode isn't installed. Opening the Mac App Store page for Xcode. Install it, open it once, then run this again."
  open "macappstore://apps.apple.com/app/xcode/id497799835"; exit 1
fi
XV=$(/usr/bin/xcodebuild -version 2>/dev/null | head -1 || true); echo "$XV"
case "$XV" in "Xcode 2"[6-9]*|"Xcode 3"*) ;; *) echo "Note: Apple needs apps built with Xcode 26 or newer. If App Store Connect refuses the upload, update Xcode in the App Store (it needs macOS 15.6 or newer).";; esac
sudo -n true 2>/dev/null && sudo xcode-select -s /Applications/Xcode.app/Contents/Developer 2>/dev/null || true

# 2. Node.js 24 (installed just for this project, in your home folder, no password needed)
NODE_OK=0
if command -v node >/dev/null 2>&1; then V=$(node -v | sed 's/v//; s/\..*//'); [ "$V" -ge 24 ] && NODE_OK=1; fi
if [ $NODE_OK = 0 ]; then
  if [ ! -x "$NODE_DIR/bin/node" ]; then
    echo "Downloading Node.js 24 (only used for this project)..."
    F=$(curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep -o 'node-v24[^ ]*-darwin-arm64.tar.gz' | head -1)
    mkdir -p "$NODE_DIR" && curl -fsSL "https://nodejs.org/dist/latest-v24.x/$F" | tar -xz -C "$NODE_DIR" --strip-components 1
  fi
  export PATH="$NODE_DIR/bin:$PATH"
fi
echo "Node $(node -v)"

# 3. The project
mkdir -p "$HOME/Developer"
if [ -d "$DIR/.git" ]; then echo "Updating the project (your Xcode signing settings are kept)..."; git -C "$DIR" stash -q || true; git -C "$DIR" pull --ff-only; git -C "$DIR" stash pop -q 2>/dev/null || true
else echo "Downloading the project..."; git clone https://github.com/Steiner007/fireteam-rush-solo.git "$DIR"; fi
cd "$DIR"

# 4. Build the app project and open it
npm install --no-fund --no-audit
npx cap sync ios
echo
echo "Done. Xcode is opening the app project."
echo "Next: click App in the left list > Signing & Capabilities > Team: pick your Apple Developer account."
open ios/App/App.xcodeproj
