#!/usr/bin/env python3
"""Builds the App Store web bundle in docs/ from the co-op GitHub game in coop/.

coop/ is an exact copy of github.com/Steiner007/fireteam-rush (commit in coop/SOURCE-COMMIT.txt).
This script copies it into docs/ and makes the few changes the iPhone app needs:
  - fonts load from the app instead of Google Fonts, icons are local
  - saves are mirrored into the app's own storage (boot.js) and the phone buzzes (app.js)
  - the public "Friends" lobby is off (strangers could see names there); squads by private code stay
  - claude.ai wording and links are removed; squad invites share the code only
  - small bug fixes: squad health shown as +4500%, invasion bar hidden under the boss bar
Run:  python3 tools/make-app.py
"""
import hashlib, os, re, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C, D = os.path.join(ROOT, 'coop'), os.path.join(ROOT, 'docs')

def rep(s, old, new, count=1, need=True):
    if old not in s:
        if need: sys.exit('patch not found: ' + old[:80])
        return s
    return s.replace(old, new, count)

# ---------- game.js ----------
g = open(os.path.join(C, 'game.js'), encoding='utf-8').read()
g = rep(g, "const fmtStat = (k, v) => ['hp', 'regen',", "const fmtStat = (k, v) => ['hp', 'sqHp', 'regen',")
g = rep(g, "  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }",
        "  if (AC) { if (AC.state !== 'running') { try { AC.resume(); } catch (e) { } } return; } // iOS also uses 'interrupted' after a call")
g = g.replace("Online play isn\\'t available in this view. Open the page on claude.ai, signed in, and try again.", "Couldn\\'t open squad play. Check your connection and try again.")
g = rep(g, "'Open the game on claude.ai, signed in, to see who\\'s on.'", "'Nobody else has the game open right now.'")
# squad invites: in the app there is no web address to open, so share the code
g = rep(g, "txt = gh ? 'Join my Fireteam Rush squad (code ' + NET.code + '): ' + location.origin + location.pathname + '?sq=' + NET.code :",
        "txt = window.Capacitor ? 'Join my Fireteam Rush squad! Open the game, tap Play with friends and enter code ' + NET.code + '.' : gh ? 'Join my Fireteam Rush squad (code ' + NET.code + '): ' + location.origin + location.pathname + '?sq=' + NET.code :")
g = rep(g, "<p class=\"muted\">They need to be added to the game in Share, and signed in to Claude.</p>", "")
g = rep(g, "const GAME_URL = 'https://claude.ai/artifact/7XKgp2VRC91PuFnAAXRudY';", "const GAME_URL = '';")
# no public lobby in the app: frInit only runs the global presence list
g = rep(g, "\nfrInit();\n", "\nif (!window.FR_NO_LOBBY) frInit();\n")
g = rep(g, "const BUILD = '", "const BUILD = 'App 1.0 · ")
assert 'claude.ai' not in g.replace("claude.ai link or GitHub", "").replace("the claude.ai page can block", "").replace("claude.ai with the PeerJS room", ""), 'claude.ai left in game.js'
open(os.path.join(D, 'game.js'), 'w', encoding='utf-8').write(g)

# ---------- index.html ----------
h = open(os.path.join(C, 'index.html'), encoding='utf-8').read()
h = re.sub(r'<link rel="apple-touch-icon"[^>]*>\n', '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n', h)
h = re.sub(r'<link rel="apple-touch-icon-precomposed"[^>]*>\n', '', h)
h = re.sub(r"<script>if \('serviceWorker'[^<]*</script>\n", '', h)
h = re.sub(r'<meta name="claude:search"[^>]*>', '<meta name="description" content="Fireteam Rush: a cartoon World War 2 phone shooter. Play solo or with up to 3 friends.">', h)
fonts = """<style>
@font-face{font-family:'Barlow Condensed';font-style:normal;font-weight:500;font-display:swap;src:url(fonts/barlow-500.woff2) format('woff2')}
@font-face{font-family:'Barlow Condensed';font-style:normal;font-weight:600;font-display:swap;src:url(fonts/barlow-600.woff2) format('woff2')}
@font-face{font-family:'Barlow Condensed';font-style:normal;font-weight:700 900;font-display:swap;src:url(fonts/barlow-700.woff2) format('woff2')}
@font-face{font-family:'Saira Stencil One';font-style:normal;font-weight:400;font-display:swap;src:url(fonts/saira-stencil.woff2) format('woff2')}
#bFriends,#friends,#onInvF,#bReset{display:none!important}
</style>"""
h = re.sub(r'<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="stylesheet" href="https://fonts.googleapis.com[^>]*>', fonts, h)
h = rep(h, 'Everyone opens this page in Claude, signed in. ', 'Everyone needs the game and an internet connection. ')
h = rep(h, " Friends need to be added to the game in Share and signed in to Claude.", "")
# invasion bar sat under the boss bar
h = rep(h, "#capB.on{display:block}", "#capB.on{display:block}\n.boss.on~#capB{top:calc(var(--st,0px) + 122px)}")
h = re.sub(r'<script src="peerjs.min.js"></script>\n<script src="peer-room.js"></script>\n<script src="game.js"></script>\n<script type="module" src="r3d.js"></script>',
           '<script src="boot.js"></script>', h)
assert 'boot.js' in h and 'googleapis' not in h and 'claude' not in h.lower(), 'index.html patch failed'
open(os.path.join(D, 'index.html'), 'w', encoding='utf-8').write(h)

for f in ['r3d.js', 'peer-room.js', 'peerjs.min.js']:
    shutil.copy(os.path.join(C, f), os.path.join(D, f))

# ---------- offline cache for the web copy ----------
v = hashlib.sha1(b''.join(open(os.path.join(D, f), 'rb').read() for f in ['index.html', 'game.js', 'r3d.js', 'boot.js', 'app.js'])).hexdigest()[:10]
sw = open(os.path.join(ROOT, 'tools', 'sw.template.js')).read().replace('__VERSION__', v)
open(os.path.join(D, 'sw.js'), 'w').write(sw)
print('built docs/ from coop/ (cache ' + v + ')')
