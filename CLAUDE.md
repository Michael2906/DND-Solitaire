# Card Game (personal project)

Michael's personal card game — NOT J&J work. Lives at `C:\Users\michael.sewell\Projects\card-game`, never on `Z:\Projects`.

## Stack
- Vite + TypeScript (vanilla DOM), Vitest for tests.
- `src/deck.ts` — card model and pure game logic (no DOM). Keep rules pure so they can be tested and simulated.
- `src/main.ts` — rendering and input only.

## Commands
- `npm run dev` — dev server at http://localhost:5173 (don't open index.html as file:// — module scripts won't run).
- `npm test` — unit tests. `npm run build` — type-check + production build.
