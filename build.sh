#!/bin/sh
# Builds docs/game.js and docs/r3d.js from src/, and stamps the offline cache version.
set -e
cd "$(dirname "$0")"
cat src/g1_data.js src/g2_sim.js src/g3_draw.js src/g4_flow.js src/g5_net.js src/g7_feat.js src/g8_inv.js src/g9_modes.js src/g6_meta.js src/g11_stats.js src/g12_drive.js src/g14_cust.js src/g15_brain.js src/g16_war.js src/g17_extras.js src/g99_solo.js > docs/game.js
cp src/r3d.js docs/r3d.js
node --check docs/game.js
V=$(cat docs/game.js docs/r3d.js docs/index.html docs/boot.js | sha1sum | cut -c1-10)
sed "s/__VERSION__/$V/" src/sw.template.js > docs/sw.js
echo "built $V"
