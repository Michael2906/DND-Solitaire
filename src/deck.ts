// Core card model. Kept free of DOM code so game rules can be unit-tested.

export const SUITS = ["♠", "♥", "♦", "♣"] as const;
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];

export interface Card {
  suit: Suit;
  rank: Rank;
}

export function createDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank })));
}

/** Fisher–Yates shuffle. Pass a seeded `random` for repeatable games and tests. */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Deal `count` cards off the top. Returns the hand and the remaining deck. */
export function deal(deck: Card[], count: number): { hand: Card[]; rest: Card[] } {
  if (count > deck.length) throw new Error(`Cannot deal ${count} from ${deck.length} cards`);
  return { hand: deck.slice(0, count), rest: deck.slice(count) };
}

export function isRed(card: Card): boolean {
  return card.suit === "♥" || card.suit === "♦";
}
