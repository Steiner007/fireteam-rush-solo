Bot tests (Node 22+, run from this folder after `npm i puppeteer-core @sparticuz/chromium`):
serve the web build with `npx http-server ../docs -p 8088`, then
- `SCEN='[{"chap":1,"cls":"rifle","wp":"garand","gear":2}]' node sim.mjs` plays whole missions with the bot
- `node ui.mjs` clicks through every screen, reloads mid-run to test Continue, and checks offline play
