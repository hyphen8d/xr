# Working on hyphen8d/xr

WebXR games for Colson (a kid) to play on a Meta Quest 3S, served by GitHub Pages at https://hyphen8d.github.io/xr/. The hub is `index.html`. The games are Kaiju Stomp in `stomp/`, Blossom Pond (calm breathing) in `pond/` and Runaway Robot in `robot/`. Each has its own `save.js` with the same save rules. The README explains features, test links and layout. Read it first.

## Ground rules
- **No build step.** Plain static HTML and ES modules. three.js r187 is vendored in `stomp/lib/` and resolved through the import map in `stomp/index.html`.
- **Never write `?v=` numbers** in imports or script tags. The deploy (`.github/workflows/deploy.yml` running `tools/stamp.cjs`) stamps every script with the commit id. Hand-written numbers break this and fail the check.
- **Many threads merge in parallel.** Keep diffs small and local. Put a new feature in its own module (`stomp/<feature>.js`) and add only short hook calls in `main.js`. Don't reformat or reorder code you aren't changing.
- **Saved progress** goes only through `stomp/save.js`. Add new keys to `KEYS`. Never change what an existing key holds: bump `SCHEMA` and add a `MIGRATE` step. Test flags (`?lvl`, `?sb`, `?boss`) must never write saves. Losing Colson's progress is the worst bug we can ship.
- **Version label** lives only in `version.js` (`XR_VERSION`). Bump it only when Matthew names a release.
- **Chess With Old Tock** has its own repository, [hyphen8d/chess](https://github.com/hyphen8d/chess). Here, only its hub tile, its Test Mode links and the forwarding page in `chess/` are left. Both sites share saved progress, so never write a `chess:` key.
- **Xeno** (the alien pet) has its own repository too, [hyphen8d/xeno](https://github.com/hyphen8d/xeno). Here, only its hub tile, its Test Mode links and the forwarding page in `xeno/` are left. Both sites share saved progress, so never write a `xeno:` key.

## Game rules from Matthew (don't undo these)
- Citizens are never hurt or killed. Any hit makes them hop, scatter or run away. No gore, and no odd hair-colour "wig" effects.
- No camera shake in VR (comfort). Use rumble (`stomp/haptics.js`) and visuals instead.
- No real foot-stomping mechanics. Use arm and body movement.
- Button labels are in Title Case. No rooftop billboards.
- City size N must stay odd (`cityplan.js` uses the middle cell).

## Checking your change
1. `python3 -m http.server` from the repo root, then open http://localhost:8000/stomp/ (desktop mode works without a headset).
2. `node tools/smoke.cjs` (needs Playwright) loads the hub and every test link headless. It fails on JS errors, duplicate module loads, hand-written `?v=`, lost saves, or going over the triangle and draw-call budget. The same check runs on every PR, split into the `PARTS` listed in that file: wrap a new page's block in `if (mine('its name'))` and add it to the lightest part. If your change legitimately needs more triangles, raise `BUDGET` in `tools/smoke.cjs` in the same PR and say why in the PR body. The Quest draws every view twice (no multiview), so treat tris as precious.
3. `node tools/vrview.cjs out.jpg` renders what one eye sees in the headset, with posed claws (see its header for options).
4. `window.__kaiju` in the console exposes game state and helpers (`startLevel(n)`, `givePower`, `startBoss`, `renderer`, ...). Smoke tests rely on it. Add new entries as their own `Object.assign(window.__kaiju, {...})` line near your module's setup instead of growing the big literal at the bottom of `main.js`.

## Test links
`?sb=1` sandbox · `?boss=1` boss fight · `?lvl=N` monster level N (not saved) · `?touch=1` / `?touch=0` touch controls · `?rumble=0..1` rumble strength · `?news=1` What's New screen. Add new flags to the README "Test links" list.

## Shipping
- Work on your `claude/...` branch and open a PR against `main`. Matthew merges from a card in the project thread.
- Merging to `main` deploys automatically. Allow about a minute, then reload on the Quest.
- Update the README when you add a feature, a module or a test link. For a change Colson will notice, add a kid-friendly entry at the top of `NEWS` in `stomp/news.js`.
