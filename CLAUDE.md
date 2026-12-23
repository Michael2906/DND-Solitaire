# Stronghold (personal project)

Michael's personal solo card game. It was called DND Solitaire until 2026-12-23. Repo: Michael2906/Stronghold, live at https://michael2906.github.io/Stronghold/ NOT J&J work. It lives at `C:\Users\michael.sewell\Projects\card-game`, never on `Z:\Projects`.

## Stack
- Vite + TypeScript (vanilla DOM), Vitest for tests.
- `src/game.ts` holds the rules engine (card types and helpers are in `src/cards.ts`): pure functions over a plain `GameState`, with no DOM and no `Math.random`. Every action returns a new state.
- `src/rng.ts` is a seeded RNG, so a seed always deals the same game. That is what makes friend competitions fair.
- `src/main.ts` builds the page once and then updates parts of it, so cards keep their elements and can animate. Never re-render everything with innerHTML.
- **Strongholds (expansion packs)** share the core rules and swap the monsters, weapons, abilities, art, attacks and scenery. There are two: `castle` and `sunken` (the Sunken Fortress, a drowned pirate crew and sea beasts). The pack is in the link as `?in=sunken`; no `in` means the castle, so old links still work. The same seed deals the same card ids in every pack. To add one:
  1. `src/packs/<id>.ts`: 26 monster abilities and matchups, 9 weapons with a type and an ability. Add it to `PackId` in `cards.ts` and to `PACKS` in `packs/index.ts`. `packs.test.ts` checks every pack is complete and plays it.
  2. A drawings file like `sunken-art.ts` (helpers in `draw.ts`; 120 x 120 grid; weapons point straight up), added to `LOOKS` in `art.ts`.
  3. An attacks file like `sunken-attacks.ts` (tools in `attack-kit.ts`), added in `strike()`.
  4. Colours and scenery in `style.css` under `[data-pack="<id>"]`.
  5. Measure the win rate and keep it near the others (bots: castle about 6%, sunken about 8% over 670 games).
  This repo is public, so a pack that will be sold must live in a private project instead.
- `src/monsters.ts` is the castle's bestiary: a name and drawing for each black card. `src/art.ts` draws weapons (one type per value), potions and the rest. `src/attacks.ts` has one attack animation per castle weapon; each returns the ms until the blow lands, and the health bar waits for it. Weapons are aimed with `pose()`, which puts a point of the drawing (blade tip, hammer face) on a point of the card. Phones crash on graphics memory: never let a moving element, or anything overlapping one, extend far past the screen, and draw big soft shapes small and scale them up. `src/scene.ts` is the corridor. `src/fx.ts` holds throwaway effects; game logic must never wait on them.
- **Nothing happens on the first click.** Picking a card makes it rise and glow. Its choices (`#orbs`) are circles hugging the card's bottom-right corner (his own drawing), always the same distance apart: one tucked fully inside the corner, two either side, three in an arc. They start as one circle in that same spot, expand out quickly without fading, and pull back into it when let go (he found a longer swirl too slow), and the `#peek` panel at the bottom explains what will happen; only the buttons play the card. Clicking anywhere else lets go. Michael tried a modal here and disliked it. Keep details in the panel and the main screen simple. It must never give away cards still in the deck.
- **Home screen** (`src/home.ts` builds it and its sheets; `main.ts` handles the clicks). The big button is Play, Continue (a game is waiting) or Play this seed (opened from a link). Signs lead to the Store, Leaderboard, Settings and How to play. Going home mid-game keeps the game in memory only, so a page reload loses it. Anything that would end a game in progress asks first. The Store lists every pack in `PACKS`, all free for now, with no payments. The Leaderboard is only the runs saved on this device.
- **How to play** is `src/rules.ts`. Michael wants it exact, with nothing open to misreading. Change it whenever a rule in `game.ts` changes.
- The Effects switch in Settings (and the system reduced-motion setting) adds `.calm` to `<html>`. With it on, every element must look right with no animation at all.
- `src/scores.ts` holds the localStorage run history and the competition ranking.
- Rule changes go in `game.ts`, with a test in `game.test.ts`.

## Commands
- `npm run dev` starts the dev server at http://localhost:5173. Don't open index.html as file://, because module scripts won't run.
- `npm test` runs the rules tests. `npm run build` type-checks and makes a production build.

## Rules (Michael's design)
1. You start with 20 health. Potions can't take you above 20, and damage can't take you below 0. At 0 health you lose.
2. The deck has 46 cards: 52 minus the red J/Q/K/A, plus 2 jokers.
   - Black cards are bad guys, valued 2–10, J=11, Q=12, K=13, A=14.
   - Diamonds are weapons and hearts are potions, valued 2–10.
   - Jokers are mimics.
3. A room has 4 cards. You either deal with 3 of them, or flee before touching any.
   - Fleeing puts the room on the bottom of the deck and deals 4 new cards.
   - You can't flee two rooms in a row.
4. A bad guy deals damage equal to its value. You choose to fight with your weapon (if it can be used) or your bare hands. With a weapon, you take (bad guy − weapon) damage, never below 0.
5. You carry one weapon at a time. Picking up another replaces it, even if the old one was better. A weapon keeps its value forever. After each fight it only works on bad guys weaker than its last fight. The screen shows this as **durability**: the strongest bad guy it can still fight (15 when fresh). It's thrown away once no such bad guy is left in the deck or the room.
   **Damage types:** every weapon has one: slashing (3 whip, 5 axe, 9 longsword), piercing (2 dagger, 4 spear, 6 bow), bludgeoning (7 warhammer, 8 storm staff) or holy (10 greatsword). Bare hands have none. Every bad guy is either weak to one type or resists one (in `src/packs/`).
   - Weak: a matching weapon can hit it however worn the weapon is, at full power.
   - Resists: durability still applies, and the weapon has half its power against it, rounded down.
   - The BBEG is weak only to holy. Nothing else is weak to holy or resists it. A mimic shares the trait of the card it copies.
   **Abilities** (in `src/packs/`, one file per stronghold; the lists above are the castle's):
   - Every bad guy has one that goes off by itself: when dealt, fought, watching you do something else, left for last, or fled from. A mimic has the ability of the card it copies. A mimic left for last shuffles away, so its "last" ability doesn't go off.
   - Changes to a card's value last while it stays in play, including when it follows you, and wear off if it goes back in the deck.
   - Every weapon has one the player can use once per weapon. It doesn't count as dealing with a card. Ones that change a hit (`charge: true`) are a purple circle on the bad guy's card, and one click attacks with the weapon and the ability together. Michael didn't want a separate "ready it" step. The rest are used from the weapon in your hand.
   - **The BBEG has no ability and is always worth 15.** Michael wants it left alone: nothing raises or lowers it.
   Only the first potion you use in each room heals you. Any others are just discarded.
6. When a room is cleared, the 4th card carries over and 3 new cards are dealt.
7. Jokers (mimics):
   - A joker only turns into a card once all 4 cards are on the table. It then copies the top card of the deck, so it previews the next card coming.
   - If it would copy the other joker, the deck is shuffled and it tries again.
   - If there's no card left to copy, the joker becomes **the BBEG**: a bad guy worth 15. You defeat it by fighting it and surviving, but it only counts if you also escape.
   - Two jokers dealt into the same room never copy anything: they fuse into a single BBEG, still worth 15, and the next card is dealt so the room has 4 again (unless the deck is empty).
   - If a fused BBEG is fled, it stays the BBEG and goes to the bottom of the deck with the rest of the room. The deck is not shuffled.
   - Once fused, the BBEG is a regular card: left over, it follows you into the next room. Only jokers that are still mimics cause shuffles.
   - If a mimic joker is the card left over after 3 interactions, it is shuffled back into the deck and 4 new cards are dealt instead of 3.
   - If a mimic joker is fled, the deck is shuffled and the joker turns back into a joker.
8. You win when the deck and the room are both empty. You must deal with every card, including the whole last room.
9. Competition ranking: defeating the BBEG and escaping beats everything, and among BBEG slayers fewer rooms wins. Next, any escape beats any death. Among escapes, fewer rooms wins. Among deaths, more rooms wins.

## Calls I made where the rules were silent (ask Michael before changing)
- **Room count:** fled rooms count toward "rooms". You still walked through them.
- **Fleeing with an empty deck:** not allowed, since there's nothing new to deal.
- **Mimic weapons:** they keep the copied value and show as "Mimic 7♦".
- **Potions at full health:** drinking one still uses up the room's healing potion.
- **BBEG and weapons:** apart from the holy greatsword, only a fresh weapon works on the BBEG, since a used one only hits bad guys weaker than its last fight, and nothing else is worth more than 14.
- **Weakness and wear:** hitting a weakness wears a weapon like any fight, but never raises its durability. Michael tried "no wear on a weakness" on 2026-12-23 and undid it.
- **Gorgon Queen:** she can't shatter slashing weapons, but they still wear down.
- **Who is weak to what:** I picked the matchups. In each pair of equal rank, one is weak and one resists, so 13 of each.
- **Keeping a worn weapon:** it isn't thrown away while something weak to it is left. A worn greatsword is kept while any joker is left, since it could become the BBEG.
- **Abilities:** I made up all 35. Win rate for the bots stayed about the same (3.5% before, 4% after, 400 games each).
- **Sunken Fortress:** Michael picked the theme, new abilities, and free on the website. I made up the monsters, weapons, abilities and matchups. Its mimics are giant clams. The BBEG looks different but plays the same.
- **Previews:** fleeing or clearing a room shows its cost from this room only (`partings`, `resolve`). If a card in the next room hurts you when dealt, it's a surprise.
- **Planned:** more strongholds, some sold once each.
