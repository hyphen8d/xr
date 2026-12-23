# Libraries used by Chess Quest

| Files | What | Version | Licence |
| --- | --- | --- | --- |
| `chess.js` | [chess.js](https://github.com/jhlywa/chess.js), the rules of chess | 1.4.0 | BSD-2-Clause (`chess.LICENSE.txt`) |
| `stockfish/` | [Stockfish.js](https://github.com/nmrugg/stockfish.js), the chess engine (lite, single-threaded build) | 19.0.2 | GPL-3.0 (`stockfish/Copying.txt`) |
| `hand.js` | The bare hand under the gloves: `generic-hand` from [@webxr-input-profiles/assets](https://github.com/immersive-web/webxr-input-profiles), smoothed and packed by `tools/chess-hand/pack.cjs` | 1.0.20 | MIT (`hand.LICENSE.txt`) |

The first two are unmodified copies from npm (only chess.js's source map comment was removed). Stockfish's source
code is at the link above and at https://github.com/official-stockfish/Stockfish. It runs on its own in a
Web Worker and the game talks to it only with text messages (UCI), through `../engine.js`.
